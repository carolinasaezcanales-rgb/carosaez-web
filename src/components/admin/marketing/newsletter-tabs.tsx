"use client";

import { usePathname } from "next/navigation";
import { TabNav } from "@/components/admin/ui/tabs";

export function NewsletterTabs({ campaigns, subscribers }: { campaigns?: number; subscribers?: number }) {
  const pathname = usePathname();
  const current = pathname.startsWith("/admin/newsletter/suscriptores") ? "suscriptores" : "campanas";
  return (
    <TabNav
      current={current}
      items={[
        { value: "campanas", href: "/admin/newsletter", label: "Campañas", count: campaigns },
        { value: "suscriptores", href: "/admin/newsletter/suscriptores", label: "Suscriptores", count: subscribers },
      ]}
    />
  );
}
