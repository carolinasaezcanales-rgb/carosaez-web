import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ProfileForm } from "@/components/vendedoras/profile-form";
import { PageTitle } from "@/components/vendedoras/ui";
import { PanelPage } from "@/components/vendedoras/panel-shell";
import { requireSeller } from "@/server/auth/seller";

export const metadata: Metadata = { title: "Mis datos" };

async function ProfilePageContent() {
  const seller = await requireSeller();
  return (
    <div>
      <Link href="/vendedoras/panel" className="mb-5 inline-flex min-h-12 items-center gap-2 text-[1.0625rem] font-medium text-bronze hover:text-ink">
        <ArrowLeft className="size-5" strokeWidth={1.4} aria-hidden /> Volver al inicio
      </Link>
      <PageTitle eyebrow="Mi perfil">
        Mis <em>datos</em>
      </PageTitle>
      <ProfileForm name={seller.name} phone={seller.phone} city={seller.city} email={seller.email} />
    </div>
  );
}

export default function ProfilePage() {
  return (
    <PanelPage>
      <ProfilePageContent  />
    </PanelPage>
  );
}
