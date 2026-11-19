"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";

const KEY = "cs_admin_theme";
type Theme = "light" | "dark";

function read(): Theme {
  try {
    const stored = window.localStorage.getItem(KEY);
    if (stored === "light" || stored === "dark") return stored;
  } catch {}
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function apply(theme: Theme) {
  document.querySelector("[data-admin]")?.setAttribute("data-theme", theme);
}

const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

/** Aplica el tema guardado al contenedor del admin (el CSS lo propaga a portales con :has). */
export function ThemeSync() {
  useEffect(() => {
    apply(read());
  }, []);
  return null;
}

export function ThemeToggle({ className }: { className?: string }) {
  const theme = useSyncExternalStore<Theme>(subscribe, read, () => "light");
  const next: Theme = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      onClick={() => {
        try {
          window.localStorage.setItem(KEY, next);
        } catch {}
        apply(next);
        listeners.forEach((l) => l());
      }}
      aria-label={theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
      title={theme === "dark" ? "Modo claro" : "Modo oscuro"}
      className={className}
    >
      {theme === "dark" ? <Sun className="size-4" strokeWidth={1.3} /> : <Moon className="size-4" strokeWidth={1.3} />}
    </button>
  );
}
