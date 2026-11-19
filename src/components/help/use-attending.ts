"use client";

import { useSyncExternalStore } from "react";
import { isOpenNow } from "@/lib/support";

function subscribe(onChange: () => void) {
  const timer = setInterval(onChange, 60_000);
  return () => clearInterval(timer);
}

/** ¿Hay alguien atendiendo ahora? Falso en el servidor (evita desajustes de hidratación) y se actualiza cada minuto. */
export function useAttending() {
  return useSyncExternalStore(subscribe, isOpenNow, () => false);
}
