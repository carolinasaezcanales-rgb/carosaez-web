/** Preguntas frecuentes con <details>: funcionan sin JavaScript y son fáciles de tocar. */
export function Faq({ items }: { items: readonly { q: string; a: string }[] }) {
  return (
    <div className="divide-y divide-line border-y border-line">
      {items.map((item) => (
        <details key={item.q} className="group py-1">
          <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 py-3 font-serif text-[1.25rem] leading-snug text-ink marker:hidden [&::-webkit-details-marker]:hidden">
            {item.q}
            <span aria-hidden className="relative size-4 shrink-0 text-bronze">
              <span className="absolute inset-x-0 top-1/2 h-[1.5px] -translate-y-1/2 bg-current" />
              <span className="absolute inset-y-0 left-1/2 w-[1.5px] -translate-x-1/2 bg-current transition-transform duration-300 group-open:scale-y-0" />
            </span>
          </summary>
          <p className="pb-5 text-[1.0625rem] leading-relaxed text-ink/85">{item.a}</p>
        </details>
      ))}
    </div>
  );
}
