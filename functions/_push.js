// =====================================================================
//  Notificaciones al celular (Web Push) para Mesero y Caja.
//  · Las llaves (VAPID) se crean solas la primera vez y se guardan en D1 (tabla ajustes, clave "vapid").
//    No hay que poner nada en Cloudflare.
//  · El aviso se manda SIN contenido (así no hay que cifrarlo); el celular, al recibirlo,
//    pregunta el texto a /api/push con su propio "endpoint" y muestra la notificación.
//  · Cada celular se guarda en la tabla push_subs con su rol: "mesero" o "caja".
// =====================================================================

const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const txt = (s) => new TextEncoder().encode(s);

export async function prepararPush(DB) {
  await DB.prepare("CREATE TABLE IF NOT EXISTS push_subs (endpoint TEXT PRIMARY KEY, rol TEXT NOT NULL, creado INTEGER NOT NULL, ultimo TEXT, ultimo_t INTEGER)").run();
}

// Llaves VAPID: se crean una sola vez
export async function llavesPush(DB) {
  const fila = await DB.prepare("SELECT valor FROM ajustes WHERE clave = 'vapid'").first();
  if (fila) return JSON.parse(fila.valor);
  const par = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const privada = await crypto.subtle.exportKey("jwk", par.privateKey);
  const publica = b64u(await crypto.subtle.exportKey("raw", par.publicKey));
  const v = { publica, privada };
  // Si dos celulares la piden a la vez, se queda la primera que se guardó
  await DB.prepare("INSERT INTO ajustes (clave, valor, actualizado) VALUES ('vapid', ?1, ?2) ON CONFLICT(clave) DO NOTHING").bind(JSON.stringify(v), Date.now()).run();
  return JSON.parse((await DB.prepare("SELECT valor FROM ajustes WHERE clave = 'vapid'").first()).valor);
}

// Firma VAPID (JWT ES256) para un servicio de push (Google, Apple, Mozilla…)
export async function firmaVapid(llaves, endpoint, contacto) {
  const aud = new URL(endpoint).origin;
  const cab = b64u(txt(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const cuerpo = b64u(txt(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: contacto })));
  const llave = await crypto.subtle.importKey("jwk", llaves.privada, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const firma = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, llave, txt(`${cab}.${cuerpo}`));
  return `vapid t=${cab}.${cuerpo}.${b64u(firma)}, k=${llaves.publica}`;
}

// Avisar a todos los celulares de un rol. aviso = { titulo, cuerpo, url, tag }
export async function avisarPush(env, rol, aviso, origen) {
  try {
    const DB = env.DB; if (!DB) return { enviados: 0 };
    await prepararPush(DB);
    const subs = (await DB.prepare("SELECT endpoint FROM push_subs WHERE rol = ?1").bind(rol).all()).results;
    if (!subs.length) return { enviados: 0 };
    const llaves = await llavesPush(DB);
    const ahora = Date.now(), datos = JSON.stringify({ ...aviso, cuando: ahora });
    let enviados = 0;
    await Promise.all(subs.map(async ({ endpoint }) => {
      await DB.prepare("UPDATE push_subs SET ultimo = ?2, ultimo_t = ?3 WHERE endpoint = ?1").bind(endpoint, datos, ahora).run();
      try {
        const r = await fetch(endpoint, { method: "POST", headers: {
          Authorization: await firmaVapid(llaves, endpoint, origen || "https://manaviche.pages.dev"),
          TTL: "600", Urgency: "high", "Content-Length": "0" } });
        if (r.status === 404 || r.status === 410) await DB.prepare("DELETE FROM push_subs WHERE endpoint = ?1").bind(endpoint).run();   // celular que ya no existe
        else if (r.ok) enviados++;
        else console.log("Push", r.status, await r.text().catch(() => ""));
      } catch (e) { console.log("Push:", String(e)); }
    }));
    return { enviados };
  } catch (e) { console.log("Push general:", String(e)); return { enviados: 0 }; }
}
