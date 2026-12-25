import { decryptActivationCode } from "./activation-code.ts";
import { activationCard } from "./mail-card.ts";
import { sendCard, siteUrl } from "./mailer.ts";
import { env, serviceClient } from "./supabase.ts";

type Service = ReturnType<typeof serviceClient>;
type DeliveryError = "email_unavailable" | "configuration" | "delivery_failed";

function configured(): string | null {
  try { env("STORE_SMTP_USER"); env("STORE_SMTP_PASSWORD"); return siteUrl(); } catch { return null; }
}

export async function processActivationEmail(service: Service, entitlementId: string | null = null) {
  const claim = await service.rpc("claim_store_activation_email", { p_entitlement_id: entitlementId });
  if (claim.error) throw new Error("Unable to claim activation email");
  const job = claim.data?.[0];
  if (!job) return "not_due" as const;
  let failure: DeliveryError | null = null;
  try {
    const result = await service.from("store_entitlements")
      .select("id,user_id,order_id,product_slug,status,activation_code_ciphertext,activation_code_iv,store_orders!inner(status,user_id)")
      .eq("id", job.entitlement_id).maybeSingle();
    if (result.error || !result.data) throw new Error("Unable to read entitlement");
    const entitlement = result.data;
    const order = Array.isArray(entitlement.store_orders) ? entitlement.store_orders[0] : entitlement.store_orders;
    if (!order || order.user_id !== entitlement.user_id || entitlement.status === "revoked" ||
        !["paid", "partially_refunded"].includes(order.status)) {
      failure = "delivery_failed";
    } else {
      const { data, error } = await service.auth.admin.getUserById(entitlement.user_id);
      if (error || !data.user?.email || !data.user.email_confirmed_at) {
        failure = "email_unavailable";
      } else {
        const site = configured();
        if (!site) {
          failure = "configuration";
        } else {
          const code = await decryptActivationCode(entitlement.activation_code_ciphertext, entitlement.activation_code_iv);
          const [apps, replaced] = await Promise.all([
            service.rpc("sarh_support_products", { p_slugs: [entitlement.product_slug] }),
            service.rpc("sarh_support_was_replaced", { p_entitlement: entitlement.id }),
          ]);
          if (apps.error || !apps.data?.[entitlement.product_slug]) throw new Error("Unable to read product");
          await sendCard(data.user.email, activationCard({
            app: { slug: entitlement.product_slug, ...apps.data[entitlement.product_slug] },
            code, orderId: entitlement.order_id, site, replaced: replaced.data === true,
          }));
        }
      }
    }
  } catch {
    failure = "delivery_failed";
  }
  const finished = await service.rpc("finish_store_activation_email", {
    p_entitlement_id: job.entitlement_id,
    p_lease_id: job.lease_id,
    p_sent: failure === null,
    p_error: failure,
  });
  if (finished.error || finished.data !== true) throw new Error("Unable to record activation email result");
  return failure === null ? "sent" as const : "failed" as const;
}

export async function processOrderActivationEmails(service: Service, orderId: string) {
  const { data, error } = await service.from("store_entitlements").select("id").eq("order_id", orderId);
  if (error) throw new Error("Unable to load order email jobs");
  for (const entitlement of data ?? []) {
    await processActivationEmail(service, entitlement.id);
  }
}
