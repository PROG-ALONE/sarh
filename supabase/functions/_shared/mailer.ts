import nodemailer from "npm:nodemailer@7.0.13";
import { env } from "./supabase.ts";
import type { MailCard } from "./mail-card.ts";

/* رابط الموقع بشرطة في آخره */
export function siteUrl(): string {
  const url = new URL(env("SARH_SITE_URL"));
  if (url.protocol !== "https:" && !["127.0.0.1", "localhost"].includes(url.hostname)) throw new Error("Invalid site URL");
  return url.href.endsWith("/") ? url.href : `${url.href}/`;
}
export const adminAddress = () => Deno.env.get("STORE_ADMIN_EMAIL") || env("STORE_SMTP_USER");

export async function sendCard(to: string, card: MailCard): Promise<void> {
  const host = Deno.env.get("STORE_SMTP_HOST") || "smtp.gmail.com", port = Number(Deno.env.get("STORE_SMTP_PORT") || 465);
  const user = env("STORE_SMTP_USER"), pass = env("STORE_SMTP_PASSWORD"), from = Deno.env.get("STORE_SMTP_FROM") || `صَرح <${user}>`;
  const local = Deno.env.get("STORE_SMTP_ALLOW_LOCAL_INSECURE") === "true" && ["127.0.0.1", "localhost"].includes(host);
  if (!Number.isInteger(port) || /[\r\n]/.test(from + to)) throw new Error("Invalid email configuration");
  const transport = nodemailer.createTransport({ host, port, secure: !local && port === 465, requireTLS: !local && port !== 465, auth: local ? undefined : { user, pass }, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 });
  const result = await transport.sendMail({ from, to, subject: card.subject, text: card.text, html: card.html });
  if (!result.accepted.length) throw new Error("SMTP recipient not accepted");
}
