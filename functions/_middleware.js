// DEMO: esta copia solo funciona en su propio proyecto de Cloudflare.
// Si por error se abre como vista previa del proyecto del restaurante (…manaviche.pages.dev),
// no deja usar la base de datos, para que nunca se mezclen pedidos de prueba con los reales.
export async function onRequest(ctx) {
  const host = new URL(ctx.request.url).hostname;
  const esDelRestaurante = host === "manaviche.pages.dev" || host.endsWith(".manaviche.pages.dev");
  if (esDelRestaurante && new URL(ctx.request.url).pathname.startsWith("/api/"))
    return new Response(JSON.stringify({ ok: false, error: "Esta es la demo: ábrela en su propio link" }), { status: 403, headers: { "Content-Type": "application/json; charset=utf-8" } });
  return ctx.next();
}
