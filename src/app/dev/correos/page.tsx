import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { serverEnv } from "@/server/env";
import { mailKinds, previewMailData, renderMail } from "@/server/mail";
import { CorreosViewer } from "./viewer";

export const metadata: Metadata = { title: "Correos · desarrollo", robots: { index: false, follow: false } };

/** Solo local: lista las plantillas de correo con datos de ejemplo. 404 si APP_ENV=production. */
export default function CorreosPage() {
  return (
    <Suspense fallback={<p className="p-10 text-sm text-taupe">Cargando plantillas…</p>}>
      <Correos />
    </Suspense>
  );
}

async function Correos() {
  await connection();
  if (serverEnv.isProduction) notFound();
  const items = mailKinds.map((m) => ({
    ...m,
    ...renderMail(m.kind, previewMailData(m.kind), { to: "peter@neuramorphic.ai" }),
  }));
  return <CorreosViewer items={items} />;
}
