// Service worker for browser notifications only: it caches nothing and never
// touches page requests. Messages are sent by backend/services/pushService.js.
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data.json().data ?? {};
  } catch {
    // Not one of ours: the browser still requires a notification to be shown
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "CompareProjects", {
      body: data.body || "",
      icon: "/compare-logo.png",
      ...(data.image && { image: data.image }), // browsers that can't show it ignore it
      data: { link: data.link, open: data.open },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.link || "/", self.location.origin);
  const work = [
    // Only ever a page of this site
    self.clients.openWindow(url.origin === self.location.origin ? url.href : "/"),
  ];
  // Counts the tap for the admin's history; "api" comes from shared/push/push.js
  const { open } = event.notification.data ?? {};
  if (/^[a-f\d]{24}\/[a-f\d]{24}$/.test(open)) {
    const api = new URL(self.location.href).searchParams.get("api") || self.location.origin;
    work.push(fetch(`${api}/api/devices/opened/${open}`, { method: "POST", mode: "no-cors", keepalive: true }).catch(() => {}));
  }
  event.waitUntil(Promise.all(work));
});
