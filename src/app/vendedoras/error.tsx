"use client";

import { BigButton, BigLink, Notice } from "@/components/vendedoras/ui";

export default function SellersError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="contenido" className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-5 px-5 py-16">
      <h1 className="font-serif text-[2rem] leading-tight text-ink">Algo no salió como esperábamos</h1>
      <Notice tone="error">No pudimos cargar esta página. No perdiste nada: inténtalo de nuevo en un momento.</Notice>
      <BigButton onClick={reset}>Intentar de nuevo</BigButton>
      <BigLink variant="outline" href="/vendedoras">
        Volver al inicio
      </BigLink>
    </main>
  );
}
