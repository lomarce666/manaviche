// /api/push — lo usa el celular (service worker) al recibir un aviso:
// manda su "endpoint" y recibe el texto de la última notificación que le corresponde.
// No necesita la clave: el endpoint es una dirección larga y secreta que solo conoce ese celular.
import { prepararPush } from "../_push.js";

const responder = (status, datos) => new Response(JSON.stringify(datos), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

export async function onRequestPost({ request, env }) {
  let d = {}; try { d = await request.json(); } catch {}
  const endpoint = String(d.endpoint ?? "");
  if (!env.DB || !endpoint.startsWith("https://")) return responder(400, { ok: false });
  await prepararPush(env.DB);
  const f = await env.DB.prepare("SELECT ultimo FROM push_subs WHERE endpoint = ?1").bind(endpoint).first();
  if (!f || !f.ultimo) return responder(404, { ok: false });
  return responder(200, { ok: true, ...JSON.parse(f.ultimo) });
}

export async function onRequest() { return responder(405, { ok: false }); }
