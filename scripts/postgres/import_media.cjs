/* Usage: DATABASE_URL=... node scripts/postgres/import_media.cjs < private-manifest.json
 * Manifest entries contain a source S3 GET URL, key, size and local SHA-256.
 * Never log or commit that manifest. Re-running skips previously verified objects.
 */
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { Client } = require("pg");

async function main() {
  const manifest = JSON.parse(fs.readFileSync(0, "utf8"));
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query(fs.readFileSync(path.join(__dirname, "media.sql"), "utf8"));
    for (const item of manifest) {
      const url = new URL(item.url);
      if (url.protocol !== "https:" || !/^carosaez-media-805795807372\.s3(?:\.us-east-1)?\.amazonaws\.com$/.test(url.hostname)) {
        throw Error("Unexpected source host");
      }
      const exists = await client.query("SELECT 1 FROM store.media_files WHERE object_key = $1 AND sha256 = $2 AND octet_length(content) = $3", [item.key, item.sha256, item.size]);
      if (exists.rowCount) continue;
      const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw Error("Source returned HTTP " + response.status);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length !== item.size || createHash("sha256").update(bytes).digest("hex") !== item.sha256) throw Error("Content checksum mismatch");
      await client.query(
        "INSERT INTO store.media_files (object_key, content_type, sha256, content) VALUES ($1,$2,$3,$4) ON CONFLICT (object_key) DO UPDATE SET content_type=EXCLUDED.content_type, sha256=EXCLUDED.sha256, content=EXCLUDED.content",
        [item.key, item.type, item.sha256, bytes],
      );
    }
    const ok = await client.query(
      "SELECT count(*)::int AS files, sum(octet_length(m.content))::bigint AS bytes FROM jsonb_to_recordset($1::jsonb) AS e(key text, sha256 text, size int) JOIN store.media_files m ON m.object_key=e.key AND octet_length(m.content)=e.size AND encode(sha256(m.content),'hex')=e.sha256",
      [JSON.stringify(manifest.map(({ key, sha256, size }) => ({ key, sha256, size })))],
    );
    if (ok.rows[0].files !== manifest.length) throw Error("Incomplete media import");
    console.log("MEDIA_VERIFIED", ok.rows[0]);
  } finally { await client.end(); }
}
main().catch(error => { console.error("MEDIA_FAILED", error.message.split("?")[0].slice(0,140)); process.exitCode = 1; });
