/**
 * Sube los videos de la portada al bucket de medios (CloudFront /media/*), con clave por contenido (nunca se pisa caché).
 *   node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs scripts/branding/hero-video-upload.mts <escena> <mp4-720> <webm-720> <mp4-540>
 * Imprime las claves para pegarlas en src/lib/hero-scenes.ts.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { s3 } from "@/server/aws";
import { serverEnv } from "@/server/env";

const [scene, mp4, webm, small] = process.argv.slice(2);
if (!scene || !mp4 || !webm || !small) throw new Error("uso: hero-video-upload.mts <escena> <mp4-720> <webm-720> <mp4-540>");
const out: Record<string, string> = {};
for (const [label, file, type, ext] of [["mp4", mp4, "video/mp4", "mp4"], ["webm", webm, "video/webm", "webm"], ["mobile", small, "video/mp4", "mp4"]] as const) {
  const body = readFileSync(file);
  const hash = createHash("sha256").update(body).digest("hex").slice(0, 10);
  const key = `hero/${scene}-${label === "mobile" ? "540" : "720"}-${hash}.${ext}`;
  await s3().send(new PutObjectCommand({ Bucket: serverEnv.media.bucket, Key: key, Body: body, ContentType: type, CacheControl: "public, max-age=31536000, immutable" }));
  out[label] = key;
  console.log(`subido ${key} (${(body.length / 1024).toFixed(0)} KB)`);
}
console.log(JSON.stringify(out));
