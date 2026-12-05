// =============================================================
//  GET /api/carta  → la carta que ve el cliente, con los cambios
//  hechos desde la cocina (agotados, precios, plato del día) y si
//  el local está abierto ahora. Si viene ?mesa=N&k=código, dice si
//  ese QR es válido.
// =============================================================

import { cartaEfectiva, jornadaAbierta, prepararTablas, mesaAutorizada, entrarMesa, exigeQR, responder } from "../_db.js";

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const R = await cartaEfectiva(env, request.url);
  delete R.telegram_chat_id;                       // no hace falta en el celular del cliente
  const mesa = Number(url.searchParams.get("mesa"));
  const pideQR = exigeQR(env, R);
  const mesaOk = Number.isInteger(mesa) && mesa >= 1 && mesa <= Number(R.mesas || 0);
  // Recién escaneado (?entrar=1&k=código del QR): se cambia el código por un pase de esta visita
  let visita = null;
  if (mesaOk && url.searchParams.get("entrar")) { try { visita = await entrarMesa(env, mesa, url.searchParams.get("k"), R); } catch (e) {} }
  const mesaValida = mesaOk ? (!!visita || await mesaAutorizada(env, mesa, url.searchParams.get("k"), R)) : false;
  delete R.qr_mesas;
  // Abierto = la cocina tiene un día laboral abierto ("Nuevo día laboral")
  let abierto = true;
  if (env.DB) { try { await prepararTablas(env.DB); abierto = !!(await jornadaAbierta(env.DB, false)); } catch (e) {} }
  return responder(200, { ok: true, carta: R, horario: { abierto }, exigeQR: pideQR, mesaValida, visita });
}
