/* قياس صَرح — يُستخدم في الموقع وفي كل تطبيق.
   في التطبيق:  <script src="https://sarh-site.vercel.app/sarh-track.js" data-product="khizana" defer></script>
   يرسل: معرّف جهاز عشوائي، ونوع الجهاز، والحدث (فتح أو تثبيت). لا يرسل اسماً ولا بيانات من التطبيق. */
(() => {
  "use strict";
  const URL_ = "https://skdnerwznbdvmzxofngv.supabase.co/rest/v1/rpc/track_app_event";
  const KEY = "sb_publishable_qmt-HtXJcK_zAcSf6FOBwA_0FzSbE3h";
  const local = /^(localhost|127\.|\[::1\])/.test(location.hostname) || location.protocol === "file:";
  const ua = navigator.userAgent;
  const platform = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1) ? "ios" : /android/i.test(ua) ? "android" : /windows|macintosh|linux|cros/i.test(ua) ? "desktop" : "other";
  let device = null;
  try {
    device = localStorage.getItem("sarh-device");
    if (!/^[0-9a-f-]{36}$/.test(device || "")) { device = crypto.randomUUID(); localStorage.setItem("sarh-device", device); }
  } catch { device = null; }
  function track(product, event) {
    if (!device || local || navigator.globalPrivacyControl || navigator.doNotTrack === "1") return;
    fetch(URL_, { method: "POST", keepalive: true, headers: { "Content-Type": "application/json", apikey: KEY },
      body: JSON.stringify({ p_product: product, p_event: event, p_device: device, p_platform: platform }) }).catch(() => {});
  }
  window.SarhTrack = track;
  const product = document.currentScript?.dataset.product;
  if (product) {
    track(product, "open");
    addEventListener("appinstalled", () => track(product, "install"));
    /* آيفون لا يرسل appinstalled: أول فتح من الشاشة الرئيسية يُحسب تثبيتاً. */
    if (matchMedia("(display-mode: standalone)").matches || navigator.standalone) track(product, "install");
  }
})();
