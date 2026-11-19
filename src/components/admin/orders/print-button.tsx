"use client";

import { Printer } from "lucide-react";

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="no-print inline-flex h-10 items-center gap-2 rounded-[2px] bg-[#3b322a] px-5 text-[0.6875rem] font-medium tracking-[0.2em] text-white uppercase"
    >
      <Printer className="size-4" strokeWidth={1.3} /> Imprimir
    </button>
  );
}
