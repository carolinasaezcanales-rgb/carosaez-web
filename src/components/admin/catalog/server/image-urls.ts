import { productPhotos } from "@/lib/images";
import { mediaPublicUrl } from "./media-keys";

const staticByFile: Record<string, string> = {};
for (const [slug, pair] of Object.entries(productPhotos)) {
  pair.forEach((img, i) => {
    staticByFile[`${slug}-${i + 1}.jpg`] = img.src;
    staticByFile[`${slug}-${i + 1}`] = img.src;
  });
}

/** Resuelve una clave de imagen ("static:<archivo>" | "media:<key>" | URL) a una URL visible en el navegador. */
export function resolveImageUrl(key: string): string {
  if (key.startsWith("media:")) return mediaPublicUrl(key.slice(6));
  if (key.startsWith("static:")) return staticByFile[key.slice(7)] ?? "";
  if (/^https?:\/\//.test(key) || key.startsWith("/")) return key;
  return mediaPublicUrl(key);
}
