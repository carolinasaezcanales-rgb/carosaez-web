"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import type { SellerActionResult } from "@/app/admin/(panel)/revendedoras/actions";

/** Ejecuta una acción de servidor, avisa con toast y refresca la página. Devuelve el resultado. */
export function useSellerAction() {
  const router = useRouter();
  const [, start] = useTransition();
  return async (run: () => Promise<SellerActionResult>): Promise<SellerActionResult> => {
    let res: SellerActionResult;
    try {
      res = await run();
    } catch {
      res = { ok: false, error: "No pudimos completar la acción. Revisa tu conexión e inténtalo de nuevo." };
    }
    if (res.ok) {
      toast.success(res.message);
      start(() => router.refresh());
    } else {
      toast.error(res.error);
    }
    return res;
  };
}
