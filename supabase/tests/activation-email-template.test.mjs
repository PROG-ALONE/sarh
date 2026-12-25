import test from "node:test";
import assert from "node:assert/strict";
import { activationCard, noteCard } from "../functions/_shared/mail-card.ts";

const base = { app: { slug: "khizana", name: "خِزانة", accent: "#0f4a3a" }, code: "SARH-ABCD-1234-EFGH-5678", orderId: "0a1b2c3d-order", site: "https://sarh.example/" };

test("activation card welcomes the buyer, with the code in both parts", () => {
  const m = activationCard(base);
  assert.match(m.subject, /خِزانة/); assert.match(m.html, /dir="rtl"/); assert.match(m.html, /أهلاً بك في خِزانة/);
  for (const part of [m.text, m.html]) { assert.ok(part.includes(base.code)); assert.ok(part.includes("https://sarh.example/account.html#purchases")); }
});
test("replacement card says the old code is cancelled", () => {
  const m = activationCard({ ...base, replaced: true });
  assert.match(m.subject, /الجديد/); assert.match(m.text, /أُلغي/);
});
test("a product added from the admin gets the general card", () => {
  const m = activationCard({ ...base, app: { slug: "constructor", name: "كتاب النحو", kind: "book", accent: "red" } });
  assert.match(m.html, /assets\/mail\/sarh\.jpg/); assert.match(m.html, /#24408e/); assert.match(m.text, /نزّل نسختك/);
});
test("cards escape untrusted values", () => {
  const evil = '<img src=x onerror="1">';
  assert.ok(!activationCard({ ...base, app: { slug: "x", name: evil } }).html.includes("<img src=x"));
  assert.ok(!noteCard({ subject: "s", title: evil, body: `${evil}\nسطر`, site: base.site }).html.includes("<img src=x"));
});
