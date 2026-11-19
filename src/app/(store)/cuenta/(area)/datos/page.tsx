import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountPageSkeleton } from "@/components/account/page-skeleton";
import { ProfileForm } from "@/components/account/profile-form";
import { getMyProfileAction } from "@/server/auth/customer-actions";
import { requireCustomer } from "@/server/auth/customer";

export const metadata: Metadata = { title: "Mis datos" };

async function DataContent() {
  await requireCustomer("/cuenta/datos");
  const profile = await getMyProfileAction();
  if (!profile) return null;
  return (
    <section aria-labelledby="mis-datos">
      <h2 id="mis-datos" className="font-serif text-[1.6rem] text-ink">
        Mis datos
      </h2>
      <p className="mt-2 mb-8 max-w-xl text-[0.875rem] text-taupe">Los usamos para completar tu compra más rápido y emitir tu boleta.</p>
      <ProfileForm profile={profile} />
    </section>
  );
}

export default function DataPage() {
  return (
    <Suspense fallback={<AccountPageSkeleton />}>
      <DataContent />
    </Suspense>
  );
}
