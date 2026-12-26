"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const read = (f) => fs.readFileSync(path.join(__dirname, f), "utf8");
global.window = global.window || {}; require("./catalog.js"); const C = global.window.SarhCatalog;
const prices = { khizana: 45000, dhura: 35000, mihwer: 17500, myschool: 65000 };
const sql = read("supabase/migrations/202612240002_platform_growth.sql");

test("store prices match the catalog, the product pages and the database", () => {
  for (const [slug, price] of Object.entries(prices)) {
    const item = C.get(slug); assert.equal(item.price, price, slug);
    assert.ok(!read(C.pageOf(item)).includes(price.toLocaleString("en-US")) && !read(C.pageOf(item)).includes(`"price":`), `no fixed price is written in the page of ${slug}`);
  }
  assert.match(sql, /65000/, "database price for kurras");
  assert.equal(C.bundle.price, 115000); assert.deepEqual(C.items.filter((i) => i.bundle).map((i) => i.slug).sort(), Object.keys(prices).sort());
});

test("the cart charges the bundle price for the four bundle apps, never more", () => {
  const four = Object.keys(prices).map(C.get), was = four.map((i) => i.buyable); four.forEach((i) => { i.buyable = true; });
  const all = C.quote(Object.keys(prices)); assert.equal(all.total ?? all.subtotal, 115000);
  assert.equal(C.quote(["khizana", "dhura"]).subtotal, 80000); four.forEach((i, n) => { i.buyable = was[n]; });
});

test("an app that is not ready keeps its place only: no page details, no cart, no bundle", () => {
  const { files } = require("./scripts/build-pages.cjs"), soon = C.items.filter(C.waiting); assert.deepEqual(soon.map((i) => i.slug), ["dhura"]);
  assert.equal(C.waiting(C.get("rukhba")), false, "Rukba opens, so its page stays");
  for (const i of soon) { const html = read(C.pageOf(i)); assert.ok(!html.includes(i.description) && !html.includes("application/ld+json") && html.includes("noindex") && html.includes("قريباً")); assert.ok(!files["sitemap.xml"].includes(i.slug)); assert.equal(C.quote([i.slug]).items.length, 0); }
  assert.equal(C.bundleOpen(), false); assert.equal(C.quote(Object.keys(prices)).payload.includes("bundle"), false); assert.equal(C.quote(["khizana", "myschool", "mihwer"]).upgrade, null);
});

test("generated pages are in sync with the catalog", () => {
  const { files } = require("./scripts/build-pages.cjs");
  for (const [file, html] of Object.entries(files)) assert.equal(read(file), html, `${file}: run node scripts/build-pages.cjs`);
});

test("old Darb and Darajati links lead to Kurras", () => {
  for (const old of ["darb", "myschool"]) assert.match(read(`products/${old}.html`), /url=kurras\.html/);
  assert.equal(C.get("darb"), undefined);
});

test("product pages link to help", () => { for (const slug of Object.keys(prices)) assert.ok(read(C.pageOf(C.get(slug))).includes('href="../help.html"'), slug); });

test("checkout stays closed", () => { assert.match(read("supabase-config.js"), /checkoutEnabled: false/); });

test("admin sign-in link targets the account page", () => {
  const admin = read("admin.html"); assert.match(admin, /href="account\.html" hidden/); assert.ok(!admin.includes("index.html#account"));
  assert.match(read("account.js"), /accountAdminLink"\)\.hidden = !account\.is_admin/, "admins see the dashboard button");
  assert.match(read("account.html"), /id="accountAdminLink" href="admin\.html" hidden/);
});

test("help page covers every licensing section and links the license center", () => {
  const help = read("help.html");
  for (const id of ["status", "trial", "codes", "licenses", "account", "refunds", "email", "support"]) assert.ok(help.includes(`id="${id}"`), `help section ${id}`);
  assert.ok(help.includes("account.html#licenses")); assert.ok(!help.includes("mailto:"), "help must not invent a support email");
  assert.ok(read("site.js").includes('"help.html"')); assert.ok(read("account.html").includes('id="licenses"'));
});

test("no unfinished placeholders or missing local files on public pages", () => {
  const pages = fs.readdirSync(__dirname).filter((f) => f.endsWith(".html")).concat(fs.readdirSync(path.join(__dirname, "products")).filter((f) => f.endsWith(".html")).map((f) => `products/${f}`));
  for (const page of pages) { const html = read(page); assert.ok(!/OWNER-PROVIDED|TODO|lorem/i.test(html), page);
    for (const [, ref] of html.matchAll(/(?:src|href|poster)="([^"#?]+)[^"]*"/g)) if (!ref.includes("//")) assert.ok(fs.existsSync(path.join(__dirname, path.dirname(page), ref)), `${page} -> ${ref}`); }
  for (const i of C.items) for (const s of i.shots || []) assert.ok(fs.existsSync(path.join(__dirname, s.src)), s.src);
});

test("email codes stay hidden until the mail server is ready", () => {
  if (/emailCodeReady: true/.test(read("supabase-config.js"))) return;
  assert.match(read("account.js"), /if \(!emailCode\)/); assert.ok(read("account.html").includes('id="googleBtn"'));
  assert.ok(!/رمز يصلك على بريدك/.test(read("index.html"))); assert.ok(!/فيصلك رمز/.test(read("help.html") + read("assistant.js")));
});

test("a changed cart never reuses an older payment request", () => {
  const cart = read("store-cart.js"); assert.match(cart, /saved\?\.cart === cart && saved\.key \? saved\.key : crypto\.randomUUID\(\)/);
});

test("function calls send only the headers the functions allow", () => {
  const code = read("store-backend.js"), call = code.slice(code.indexOf("async function functionRequest"), code.indexOf("function isCheckoutEnabled"));
  assert.ok(!code.includes("functions.invoke("), "supabase-js adds x-client-info, which the deployed functions reject");
  const sent = [...call.matchAll(/"?(Content-Type|apikey|Authorization)"?:/g)].map((m) => m[1].toLowerCase());
  assert.deepEqual(sent.sort(), ["apikey", "authorization", "content-type"]);
});

test("server functions are granted the tables they read, and nothing for visitors", () => {
  const sql = read("supabase/migrations/202612250001_service_role_grants.sql"), dir = path.join(__dirname, "supabase/functions");
  const files = fs.readdirSync(dir, { recursive: true }).filter((f) => f.endsWith(".ts")).map((f) => fs.readFileSync(path.join(dir, f), "utf8")).join("\n");
  for (const [, table] of files.matchAll(/\.from\("([a-z_]+)"\)/g)) assert.ok(sql.includes(`public.${table}`), `service_role needs ${table}`);
  assert.ok(!/to (anon|authenticated|public)\b/.test(sql));
});

test("prices come from the admin: a new price reaches the cart, and a dearer bundle is never forced", () => {
  const rows = (over = {}) => [...C.items.map((i) => ({ slug: i.slug, price_iqd: i.price, final_price_iqd: over[i.slug] ?? i.price, buyable: !!i.price })), { slug: "bundle", price_iqd: 115000, final_price_iqd: 115000 }], four = Object.keys(prices);
  const real = rows(); assert.notEqual(C.live, true); C.merge(rows({ khizana: 50000 })); assert.equal(C.live, true); assert.equal(C.quote(["khizana"]).subtotal, 50000);
  C.merge(rows({ khizana: 20000, myschool: 20000 })); const q = C.quote(four); assert.equal(q.subtotal, 92500); assert.ok(!q.payload.includes("bundle")); assert.equal(C.quote(four.slice(0, 3)).upgrade, null);
  C.merge(real); assert.equal(C.quote(four).subtotal, 115000);
});
