"use client";

import { Montserrat, Playfair_Display } from "next/font/google";
import { useEffect, useTransition } from "react";
import { Wordmark } from "@/components/brand/logo";
import { StarDivider } from "@/components/brand/sparkle";
import { Button, buttonStyles } from "@/components/ui/button";
import { site } from "@/lib/site";
import "./globals.css";

// global-error reemplaza al layout raíz: declara sus propias fuentes y estilos.
const playfair = Playfair_Display({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-playfair",
  display: "swap",
});

const montserrat = Montserrat({
  subsets: ["latin"],
  variable: "--font-montserrat",
  display: "swap",
});

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="es-CL" className={`${playfair.variable} ${montserrat.variable}`}>
      <body className="min-h-dvh bg-cream text-ink antialiased">
        <title>{`Volvemos enseguida · ${site.name}`}</title>
        <main className="flex min-h-dvh flex-col items-center justify-center px-6 py-16 text-center">
          <Wordmark className="text-[2.6rem] md:text-[3.2rem]" />
          <p className="eyebrow mt-16 text-taupe">Algo no salió bien</p>
          <h1 className="mt-5 max-w-xl font-serif text-display-md text-ink">
            Volvemos <em className="text-bronze">enseguida</em>
          </h1>
          <p className="mt-5 max-w-md text-[0.95rem] leading-relaxed text-taupe">
            Tuvimos un problema inesperado al cargar la tienda. Inténtalo de nuevo en unos segundos.
          </p>
          <div className="mt-10 flex w-full max-w-xs flex-col gap-3 sm:max-w-none sm:w-auto sm:flex-row">
            <Button onClick={() => startTransition(() => retry())} disabled={pending} aria-busy={pending}>
              {pending ? "Reintentando…" : "Intentar de nuevo"}
            </Button>
            {/* Navegación completa a propósito: recarga el layout raíz desde cero. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" className={buttonStyles({ variant: "outline" })}>
              Ir al inicio
            </a>
          </div>
          <StarDivider className="mt-14 w-28" />
          <p className="mt-6 text-[0.75rem] text-taupe">
            ¿Necesitas ayuda? Escríbenos a{" "}
            <a href={`mailto:${site.email}`} className="text-ink underline decoration-line underline-offset-4">
              {site.email}
            </a>
          </p>
        </main>
      </body>
    </html>
  );
}
