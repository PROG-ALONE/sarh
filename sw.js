/* إشعارات صَرح على الهاتف والحاسوب. لا يخزّن صفحة ولا بيانات. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => { let d = {}; try { d = JSON.parse(e.data.text()); } catch { return; } if (!d.sarh) return; e.waitUntil(self.registration.showNotification(String(d.title || "صَرح"), { body: String(d.body || ""), tag: d.tag, icon: "/assets/brand/icon-192.png", lang: "ar", dir: "rtl", data: { url: String(d.url || "/") } })); });
self.addEventListener("notificationclick", (e) => { e.notification.close(); const u = new URL(e.notification.data?.url || "/", self.location.origin); if (u.origin !== self.location.origin) return; e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((w) => w[0] ? w[0].focus().then((c) => c.navigate(u.href)).catch(() => self.clients.openWindow(u.href)) : self.clients.openWindow(u.href))); });
