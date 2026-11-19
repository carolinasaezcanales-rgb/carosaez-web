import { cn } from "@/lib/utils";

function Stars({ className }: { className?: string }) {
  return (
    <span className={cn("flex gap-0.5", className)}>
      {Array.from({ length: 5 }, (_, index) => (
        <svg key={index} viewBox="0 0 24 24" className="size-3" fill="currentColor" aria-hidden>
          <path d="M12 2.6l2.75 6.03 6.6.7-4.93 4.45 1.38 6.5L12 16.95l-5.8 3.33 1.38-6.5L2.65 9.33l6.6-.7L12 2.6Z" />
        </svg>
      ))}
    </span>
  );
}

/** Calificación con estrellas parciales y número de reseñas. */
export function Rating({ value, count, className }: { value: number; count?: number; className?: string }) {
  const label = `${value.toLocaleString("es-CL", { maximumFractionDigits: 1 })} de 5`;
  return (
    <span className={cn("inline-flex items-center gap-2 text-[0.75rem] text-taupe", className)}>
      <span className="relative inline-flex" role="img" aria-label={`Calificación ${label}`}>
        <Stars className="text-beige" />
        <span className="absolute inset-0 overflow-hidden" style={{ width: `${(value / 5) * 100}%` }}>
          <Stars className="text-gold" />
        </span>
      </span>
      <span className="tabular-nums">
        {value.toLocaleString("es-CL", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
        {count !== undefined && <span className="text-taupe/70"> ({count})</span>}
      </span>
    </span>
  );
}
