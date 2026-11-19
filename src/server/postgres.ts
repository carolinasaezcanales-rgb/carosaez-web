import "server-only";
import { Pool } from "pg";

const cache = globalThis as typeof globalThis & { carosaezPg?: Pool };

export function postgres() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required");
  return cache.carosaezPg ??= new Pool({ connectionString, max: 5 });
}

export async function transaction<T>(run: (client: import("pg").PoolClient) => Promise<T>): Promise<T> {
  const client = await postgres().connect();
  let discard = false;
  try {
    await client.query("BEGIN");
    const result = await run(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch { discard = true; }
    throw error;
  } finally {
    client.release(discard);
  }
}
