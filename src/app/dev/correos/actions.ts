"use server";

import { serverEnv } from "@/server/env";
import { mailKinds, previewMailData, sendMail } from "@/server/mail";

/** Único destinatario permitido para pruebas. */
const TEST_RECIPIENT = "peter@neuramorphic.ai";

export async function sendTestMail(kind: string): Promise<{ ok: boolean; id?: string; error?: string }> {
  if (serverEnv.isProduction) return { ok: false, error: "No disponible en producción" };
  const entry = mailKinds.find((m) => m.kind === kind);
  if (!entry) return { ok: false, error: "Plantilla desconocida" };
  const result = await sendMail(entry.kind, TEST_RECIPIENT, previewMailData(entry.kind), { subjectPrefix: "[Prueba] ", tags: { test: "true" } });
  return { ok: result.ok, id: result.id, error: result.error };
}
