/**
 * Genera un clip de la modelo con Gemini Omni Flash (Interactions API) a partir de una foto.
 *   node --env-file=.env.local scripts/branding/hero-video.mjs --image <foto> --out <archivo.mp4> --prompt-file <txt>
 *        [--aspect 9:16|16:9] [--res 720p|1080p]
 * Omni no tiene parámetro de duración: se pide en el prompt con marcas de tiempo ([0-10s]). El audio que genera se descarta después (ffmpeg -an).
 */
import { readFileSync, writeFileSync } from "node:fs";
const args = process.argv.slice(2);
const opt = (n, d = "") => { const i = args.indexOf(`--${n}`); return i >= 0 ? (args[i + 1] ?? d) : d; };
const KEY = process.env.GEMINI_API_KEY;
if (!KEY) throw new Error("falta GEMINI_API_KEY");
const image = opt("image");
const out = opt("out", "clip.mp4");
const prompt = readFileSync(opt("prompt-file"), "utf8").trim();
const body = {
  model: "gemini-omni-1.1-flash",
  input: [
    { type: "image", data: readFileSync(image).toString("base64"), mime_type: /\.png$/i.test(image) ? "image/png" : "image/jpeg" },
    { type: "text", text: prompt },
  ],
  response_format: { type: "video", aspect_ratio: opt("aspect", "9:16"), resolution: opt("res", "720p"), delivery: "uri" },
  store: true,
};
const base = "https://generativelanguage.googleapis.com/v1beta";
console.log("generando con gemini-omni-1.1-flash …", body.response_format.aspect_ratio, body.response_format.resolution);
const t0 = Date.now();
const res = await fetch(`${base}/interactions?key=${KEY}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const json = await res.json();
console.log(`respuesta en ${Math.round((Date.now() - t0) / 1000)} s, HTTP ${res.status}`);
if (json.error) { console.error("error:", JSON.stringify(json.error).slice(0, 700)); process.exit(1); }
const content = (json.steps ?? []).flatMap((s) => s.content ?? []);
const video = content.find((c) => c.type === "video") ?? (json.output_video ? { ...json.output_video, type: "video" } : null);
if (!video) { console.error("sin video en la respuesta:", JSON.stringify(json).slice(0, 900)); process.exit(1); }
let bytes;
if (video.data) bytes = Buffer.from(video.data, "base64");
else {
  const uri = video.uri;
  const id = /files\/([^:/?]+)/.exec(uri)?.[1];
  for (let i = 0; id && i < 60; i++) {
    const st = await (await fetch(`${base}/files/${id}?key=${KEY}`)).json();
    if (st.state === "ACTIVE") break;
    if (st.state === "FAILED") { console.error("falló el procesamiento"); process.exit(1); }
    await new Promise((r) => setTimeout(r, 5000));
  }
  const dl = await fetch(`${uri}${uri.includes("?") ? "&" : "?"}key=${KEY}`, { redirect: "follow" });
  bytes = Buffer.from(await dl.arrayBuffer());
}
writeFileSync(out, bytes);
console.log("guardado:", out, `(${(bytes.length / 1048576).toFixed(1)} MB)`);
