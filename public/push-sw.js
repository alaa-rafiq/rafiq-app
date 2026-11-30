// Handles phone push messages (missed-dose alerts for caregivers). Imported by the generated service worker.
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = { title: "رفيق", body: event.data ? event.data.text() : "" }; }
  event.waitUntil(
    self.registration.showNotification(data.title || "رفيق", {
      body: data.body || "",
      tag: data.tag || "rafiq",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      lang: data.lang || "ar",
      dir: data.lang === "en" ? "ltr" : "rtl",
      data: { url: data.url || "/" },
    })
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) if ("focus" in c) return c.focus();
      return self.clients.openWindow(url);
    })
  );
});
