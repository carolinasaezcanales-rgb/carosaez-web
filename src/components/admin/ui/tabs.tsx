"use client";

import { Tabs as RadixTabs } from "radix-ui";
import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Pestañas con estado local (Radix). */
export const Tabs = RadixTabs.Root;

export function TabsList({ className, ...props }: ComponentProps<typeof RadixTabs.List>) {
  return (
    <RadixTabs.List
      className={cn("adm-scroll mb-5 flex gap-1 overflow-x-auto border-b border-line", className)}
      {...props}
    />
  );
}

export function TabsTrigger({ className, ...props }: ComponentProps<typeof RadixTabs.Trigger>) {
  return (
    <RadixTabs.Trigger
      className={cn(
        "relative -mb-px inline-flex h-10 items-center gap-2 border-b-2 border-transparent px-3.5 text-[0.8125rem] whitespace-nowrap text-taupe transition-colors hover:text-ink data-[state=active]:border-gold-deep data-[state=active]:text-ink",
        className,
      )}
      {...props}
    />
  );
}

export function TabsContent({ className, ...props }: ComponentProps<typeof RadixTabs.Content>) {
  return <RadixTabs.Content className={cn("focus-visible:outline-none", className)} {...props} />;
}

/** Pestañas como enlaces (el estado vive en la URL). */
export function TabNav({
  items,
  current,
  className,
}: {
  items: { href: string; label: string; count?: number; value: string }[];
  current: string;
  className?: string;
}) {
  return (
    <nav aria-label="Secciones" className={cn("adm-scroll mb-5 flex gap-1 overflow-x-auto border-b border-line", className)}>
      {items.map((item) => {
        const active = item.value === current;
        return (
          <Link
            key={item.value}
            href={item.href}
            aria-current={active ? "page" : undefined}
            scroll={false}
            className={cn(
              "-mb-px inline-flex h-10 items-center gap-2 border-b-2 px-3.5 text-[0.8125rem] whitespace-nowrap transition-colors",
              active ? "border-gold-deep text-ink" : "border-transparent text-taupe hover:text-ink",
            )}
          >
            {item.label}
            {item.count !== undefined && (
              <span className="tnum rounded-[2px] bg-sand px-1.5 text-[0.6875rem] text-taupe">{item.count}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
