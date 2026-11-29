import { postgres } from "@/server/postgres";

export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const key = path.join("/");
  const isPublic = (path[0] === "products" && key.endsWith(".avif")) ||
    (path[0] === "hero" && /\.(webm|mp4)$/.test(key));
  if (!isPublic || path.some(segment => !segment || segment === ".." || segment === ".")) {
    return new Response(null, { status: 404 });
  }

  const { rows } = await postgres().query(
    "SELECT content_type, sha256, octet_length(content) AS size FROM store.media_files WHERE object_key = $1", [key],
  );
  if (!rows.length) return new Response(null, { status: 404 });
  const { content_type, sha256, size } = rows[0];
  // Los nombres llevan un hash del contenido (…-78f16ed4.avif): si la foto cambia, cambia el nombre. Por eso el
  // navegador y el CDN pueden guardarla un año sin volver a preguntar. Sin hash en el nombre, una hora.
  const hashed = /-[0-9a-f]{8,}\.[a-z0-9]+$/.test(key);
  const headers = new Headers({
    "Content-Type": content_type, ETag: `"${sha256}"`,
    "Cache-Control": hashed ? "public, max-age=31536000, immutable" : "public, max-age=3600", "Accept-Ranges": "bytes",
    "X-Content-Type-Options": "nosniff",
  });
  if (request.headers.get("if-none-match") === headers.get("etag")) return new Response(null, { status: 304, headers });

  let start = 0;
  let end = size - 1;
  const range = request.headers.get("range");
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (match && (match[1] || match[2])) {
      start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
      end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
    }
    if (!match || (!match[1] && !match[2]) || !Number.isSafeInteger(start) || start > end) {
      headers.set("Content-Range", `bytes */${size}`);
      return new Response(null, { status: 416, headers });
    }
    headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  }
  const length = end - start + 1;
  const content = await postgres().query(
    "SELECT substring(content FROM $2::int FOR $3::int) AS bytes FROM store.media_files WHERE object_key = $1 AND sha256 = $4",
    [key, start + 1, length, sha256],
  );
  if (!content.rowCount) return new Response(null, { status: 503, headers: { "Retry-After": "1" } });
  headers.set("Content-Length", String(length));
  return new Response(new Uint8Array(content.rows[0].bytes), { status: range ? 206 : 200, headers });
}
