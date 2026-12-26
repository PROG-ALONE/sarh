/* عطل 2026-12-26: رابط عودة يحمل # كان يعيد المستخدم إلى نموذج الدخول بلا نهاية. */
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const read = (f) => fs.readFileSync(path.join(__dirname, f), "utf8");
function arrive(hash, saved = {}) {
  const classes = new Set(), location = { pathname: "/account.html", search: "", hash }, root = { dataset: {}, style: {}, classList: { add: (c) => classes.add(c) } };
  const localStorage = Object.assign(Object.create({ getItem: () => null }), saved), window = {};
  vm.runInNewContext(read("theme-mode.js"), { window, location, localStorage, URLSearchParams, matchMedia: () => ({ matches: false }), history: { replaceState: (_a, _b, url) => { location.hash = url.slice(url.indexOf("#")); } }, document: { documentElement: root, querySelector: () => null } });
  return { classes, location, arrival: window.SARH_ARRIVAL };
}
test("a doubled hash is repaired before the session is read", () => {
  const r = arrive("#security#access_token=a.b.c&refresh_token=r"); assert.equal(r.location.hash, "#access_token=a.b.c&refresh_token=r"); assert.ok(r.classes.has("arriving"));
});
test("a refused return shows the form with its reason", () => { const r = arrive("#error=access_denied&error_description=x"); assert.equal(r.arrival.error, "access_denied"); assert.ok(!r.classes.has("arriving")); });
test("a visitor sees the form at once, and a saved session does not", () => { assert.ok(!arrive("").classes.has("arriving")); assert.ok(arrive("", { "sb-x-auth-token": "1" }).classes.has("arriving")); });
test("Google returns to a clean address", () => { assert.match(read("store-backend.js"), /redirectTo: window\.location\.origin \+ window\.location\.pathname \}/); });
