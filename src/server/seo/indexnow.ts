/**
 * IndexNow: avisa a Bing (y a los demás buscadores del protocolo: Yandex, Seznam, Naver…) qué URLs del sitio son nuevas o
 * cambiaron, sin esperar a que las vuelvan a rastrear. Bing alimenta en parte las respuestas de ChatGPT y Copilot.
 *
 * - La clave es pública por diseño: se sirve en `/<clave>.txt` (public/) y solo prueba que el sitio es nuestro.
 * - Las URLs salen del mismo sitemap. La huella de cada una es su `lastModified` (las que no declaran fecha se envían una vez).
 * - Estado en `carosaez-counters`, ítem `indexnow`: la huella de lo último aceptado. El cron envía solo la diferencia.
 */
import sitemap from "@/app/sitemap";
import { serverEnv } from "@/server/env";
import { getItem, mergeItem } from "@/server/shipping/store";
import { site } from "@/lib/site";

export const INDEXNOW_KEY = "c2b93871510191f5a7eac5ce34a7b3a8";
const ENDPOINT = "https://api.indexnow.org/indexnow";
const STATE = "indexnow";

type State = { sent?: Record<string, string>; at?: string };

/** Envía a IndexNow las URLs nuevas o modificadas desde el último envío aceptado. Solo en producción. */
export async function submitIndexNow(): Promise<{ sent: number; reason?: string }> {
  if (!serverEnv.isProduction) return { sent: 0, reason: "solo en producción" };
  const host = new URL(site.url).host;
  const entries = await sitemap();
  const current = Object.fromEntries(entries.map((entry) => [entry.url, entry.lastModified ? String(entry.lastModified) : "-"]));

  const previous = (await getItem<State>(STATE))?.sent ?? {};
  const changed = Object.keys(current).filter((url) => previous[url] !== current[url] && new URL(url).host === host);
  if (changed.length === 0) return { sent: 0, reason: "sin cambios" };

  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host, key: INDEXNOW_KEY, keyLocation: `${site.url}/${INDEXNOW_KEY}.txt`, urlList: changed }),
    signal: AbortSignal.timeout(15_000),
  });
  // 200 = recibido; 202 = recibido, la clave se valida después. Cualquier otra respuesta se reintenta en la próxima pasada.
  if (response.status !== 200 && response.status !== 202) {
    throw new Error(`IndexNow respondió ${response.status}: ${(await response.text()).slice(0, 200)}`);
  }
  await mergeItem(STATE, { sent: current, at: new Date().toISOString() });
  return { sent: changed.length };
}
