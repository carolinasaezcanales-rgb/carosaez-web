"use client";

import { toast } from "sonner";

/** Copia texto al portapapeles y avisa con un toast. */
export async function copyText(text: string, done = "Copiado.") {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(done);
    return true;
  } catch {
    try {
      const area = document.createElement("textarea");
      area.value = text;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
      toast.success(done);
      return true;
    } catch {
      toast.error("No pudimos copiar. Selecciona el texto y cópialo a mano.");
      return false;
    }
  }
}
