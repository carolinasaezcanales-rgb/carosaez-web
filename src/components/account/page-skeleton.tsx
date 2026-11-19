/** Marcador de carga de cada sección de /cuenta (mientras llegan pedidos, direcciones o datos). */
export function AccountPageSkeleton() {
  return (
    <div aria-busy="true" aria-live="polite" className="space-y-5">
      <span className="sr-only">Cargando…</span>
      <div className="h-7 w-48 animate-pulse bg-sand" />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="h-40 animate-pulse rounded-[3px] bg-sand/70" />
        <div className="h-40 animate-pulse rounded-[3px] bg-sand/70" />
      </div>
    </div>
  );
}
