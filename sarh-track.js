/* قياس صَرح: معرّف جهاز عشوائي، ونوع الجهاز، والحدث. لا اسم ولا بريد ولا بيانات من التطبيق. ويتوقف لمن فعّل «لا تتبّعني». */
(() => {
  "use strict";
  const URL_ = "https://skdnerwznbdvmzxofngv.supabase.co/rest/v1/rpc/sarh_track", KEY = "sb_publishable_qmt-HtXJcK_zAcSf6FOBwA_0FzSbE3h";
  const local = /^(localhost|127\.|\[::1\])/.test(location.hostname) || location.protocol === "file:", ua = navigator.userAgent;
  const pad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const info = { os: pad ? "iPadOS" : /iPhone|iPod/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /CrOS/.test(ua) ? "ChromeOS" : /Windows/.test(ua) ? "Windows" : /Macintosh/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "",
    browser: /SamsungBrowser/.test(ua) ? "Samsung" : /Edg/.test(ua) ? "Edge" : /OPR|Opera/.test(ua) ? "Opera" : /Firefox|FxiOS/.test(ua) ? "Firefox" : /Chrome|CriOS/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "",
    kind: pad || (/Android/.test(ua) && !/Mobile/.test(ua)) ? "tablet" : /iPhone|iPod|Android/.test(ua) ? "phone" : "computer" };
  let device = null;
  try { device = localStorage.getItem("sarh-device"); if (!/^[0-9a-f-]{36}$/.test(device || "")) { device = crypto.randomUUID(); localStorage.setItem("sarh-device", device); } } catch { device = null; }
  function track(product, event, more = {}) {
    if (!device || local || navigator.globalPrivacyControl || navigator.doNotTrack === "1") return;
    fetch(URL_, { method: "POST", keepalive: true, headers: { "Content-Type": "application/json", apikey: KEY }, body: JSON.stringify({ p: { product, event, device, ...info, ...more } }) }).catch(() => {});
  }
  window.SarhTrack = track;
  if (/^sarh-site\.vercel\.app$/.test(location.hostname)) setInterval(() => { if (!document.hidden) track("sarh", "beat"); }, 60000); // للمتصلين الآن
  const product = document.currentScript?.dataset.product;
  if (product) { track(product, "open"); addEventListener("appinstalled", () => track(product, "install")); if (matchMedia("(display-mode: standalone)").matches || navigator.standalone) track(product, "install"); }
})();
