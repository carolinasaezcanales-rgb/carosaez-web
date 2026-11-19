import Link from "next/link";
import { Sparkle } from "@/components/brand/sparkle";
import { site } from "@/lib/site";
import { cn } from "@/lib/utils";

export type Crumb = { label: string; href?: string };

/** Migas de pan con datos estructurados BreadcrumbList. */
export function Breadcrumbs({ items, className }: { items: Crumb[]; className?: string }) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.label,
      ...(item.href ? { item: new URL(item.href, site.url).toString() } : {}),
    })),
  };

  return (
    <nav aria-label="Migas de pan" className={className}>
      <ol className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[0.625rem] font-medium tracking-[0.22em] text-taupe uppercase">
        {items.map((item, index) => (
          <li
            key={`${item.label}-${index}`}
            className={cn("flex items-center gap-2.5", index > 0 && index === items.length - 1 && "max-sm:hidden")}
          >
            {index > 0 && <Sparkle className="size-1.5 text-gold" />}
            {item.href && index < items.length - 1 ? (
              <Link href={item.href} className="link-underline transition-colors hover:text-ink">
                {item.label}
              </Link>
            ) : (
              <span aria-current={index === items.length - 1 ? "page" : undefined} className={cn(index === items.length - 1 && "text-ink")}>
                {item.label}
              </span>
            )}
          </li>
        ))}
      </ol>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </nav>
  );
}
