"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { signOutAction } from "@/server/auth/customer-actions";
import { useCustomer } from "@/stores/customer";

/** Cierra la sesión (revoca el token en el servidor), limpia el estado y vuelve al inicio si estabas en tu cuenta. */
export function useSignOut(onDone?: () => void) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  const signOut = () =>
    startTransition(async () => {
      await signOutAction();
      useCustomer.getState().clear();
      toast("Cerraste tu sesión. ¡Hasta pronto!");
      onDone?.();
      if (pathname.startsWith("/cuenta")) router.replace("/");
      router.refresh();
    });

  return { signOut, pending };
}
