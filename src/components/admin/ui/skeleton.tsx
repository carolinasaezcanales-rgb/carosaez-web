import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("adm-skel h-4 w-full", className)} />;
}

export function SkeletonStat() {
  return (
    <div className="rounded-[3px] border border-line bg-ivory p-5">
      <Skeleton className="h-3 w-24" />
      <Skeleton className="mt-4 h-8 w-32" />
      <Skeleton className="mt-3 h-3 w-40" />
    </div>
  );
}

export function SkeletonTable({ rows = 8, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div role="status" aria-label="Cargando" className="rounded-[3px] border border-line bg-ivory">
      <div className="flex gap-6 border-b border-line px-4 py-3.5">
        {Array.from({ length: cols }).map((_, i) => (
          <Skeleton key={i} className="h-3 w-20 flex-1" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex gap-6 border-b border-line/60 px-4 py-4 last:border-0">
          {Array.from({ length: cols }).map((_, i) => (
            <Skeleton key={i} className="h-3.5 flex-1" />
          ))}
        </div>
      ))}
      <span className="sr-only">Cargando…</span>
    </div>
  );
}

export function SkeletonPage() {
  return (
    <div role="status" aria-label="Cargando" className="space-y-8">
      <div>
        <Skeleton className="h-3 w-24" />
        <Skeleton className="mt-4 h-9 w-64" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <SkeletonStat key={i} />
        ))}
      </div>
      <SkeletonTable rows={6} />
      <span className="sr-only">Cargando…</span>
    </div>
  );
}
