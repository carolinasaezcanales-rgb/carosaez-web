import { cacheLife, cacheTag } from "next/cache";
import { getProgramSettings } from "@/server/repos/sellers";
import { DEFAULT_COOKIE_DAYS, DEFAULT_MIN_WITHDRAWAL, DEFAULT_RATE } from "@/server/sellers/rules";

/** Cifras públicas del programa (comisión, mínimo de retiro, días de memoria del enlace) para la página explicativa. */
export async function getPublicProgram(): Promise<{ ratePercent: number; minWithdrawal: number; cookieDays: number }> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  cacheTag("seller-program");
  try {
    const s = await getProgramSettings();
    return { ratePercent: Math.round(s.rate * 1000) / 10, minWithdrawal: s.minWithdrawal, cookieDays: s.cookieDays };
  } catch {
    return { ratePercent: DEFAULT_RATE * 100, minWithdrawal: DEFAULT_MIN_WITHDRAWAL, cookieDays: DEFAULT_COOKIE_DAYS };
  }
}
