import "server-only";
import { Pool } from "pg";

const cache = globalThis as typeof globalThis & { carosaezPg?: Pool };

export function postgres() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required");
  return cache.carosaezPg ??= new Pool({ connectionString, max: 5 });
}
