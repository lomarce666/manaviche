// Service worker de Mesero y Caja: SOLO para las notificaciones (no guarda páginas ni cambia nada más).
// El aviso llega sin texto; aquí se pregunta el texto a /api/push y se muestra con sonido.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

const ROL = self.registration.scope.includes("/caja") ? "caja" : "mesero";

self.addEventListener("push", (e) => {
  e.waitUntil((async () => {
    let a = null;
    try {
      const sub = await self.registration.pushManager.getSubscription();
      if (sub) {
        const r = await fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }), cache: "no-store" });
        if (r.ok) a = await r.json();
      }
    } catch (err) {}
    if (!a || !a.titulo) a = ROL === "caja"
      ? { titulo: "💵 Manaviche · Caja", cuerpo: "Hay algo nuevo para cobrar", url: "/caja", tag: "caja" }
      : { titulo: "🍽️ Manaviche · Mesero", cuerpo: "Llegó un pedido nuevo", url: "/mesero", tag: "mesero" };
    await self.registration.showNotification(a.titulo, {
      body: a.cuerpo || "", tag: a.tag || "manaviche", renotify: true, requireInteraction: ROL === "mesero",
      icon: `/iconos/${ROL}-192.png`, badge: `/iconos/${ROL}-192.png`, vibrate: [300, 120, 300, 120, 300],
      data: { url: a.url || "/" + ROL },
    });
  })());
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "/" + ROL, self.location.origin).href;
  e.waitUntil((async () => {
    const abiertas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of abiertas) if (c.url.includes("/" + ROL)) { await c.focus(); return; }
    await self.clients.openWindow(url);
  })());
});
