"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isTicketNumber, TICKET_MESSAGE_MAX, ticketStatuses } from "@/lib/support";
import { loadCustomerOrders, orderFacts } from "@/server/admin/support";
import { requireAdmin } from "@/server/auth/admin";
import { audit } from "@/server/repos/audit";
import { draftAgentReply, HelpError } from "@/server/support/assistant";
import { getThread } from "@/server/support/repo";
import { agentReply, ServiceError, setTicketStatus } from "@/server/support/service";

export type Result = { ok: true } | { ok: false; error: string };
const GENERIC = "No se pudo completar la acción. Inténtalo de nuevo.";
const number = z.string().trim().toUpperCase().refine(isTicketNumber, { error: "Número de consulta inválido." });

function fail(error: unknown): Result {
  if (error instanceof ServiceError || error instanceof HelpError) return { ok: false, error: error.message };
  console.error("[admin/soporte]", error instanceof Error ? error.message : error);
  return { ok: false, error: GENERIC };
}

const refresh = (n: string) => {
  revalidatePath("/admin/soporte");
  revalidatePath(`/admin/soporte/${n}`);
};

/** Respuesta a la clienta (correo + hilo) o nota interna. Con `resolve`, cierra la consulta en el mismo paso. */
export async function replyAction(input: { number: string; body: string; internal?: boolean; resolve?: boolean }): Promise<Result> {
  const admin = await requireAdmin();
  const parsed = z
    .object({ number, body: z.string().trim().min(2, { error: "Escribe la respuesta." }).max(TICKET_MESSAGE_MAX), internal: z.boolean().optional(), resolve: z.boolean().optional() })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa la respuesta." };
  try {
    const d = parsed.data;
    await agentReply({ number: d.number, actor: admin.email, actorName: "Caro", body: d.body, internal: d.internal, resolve: d.resolve });
    await audit.log(admin.email, d.internal ? "ticket.note" : d.resolve ? "ticket.reply_resolve" : "ticket.reply", "ticket", d.number, { chars: d.body.length });
    refresh(d.number);
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function statusAction(input: { number: string; status: (typeof ticketStatuses)[number] }): Promise<Result> {
  const admin = await requireAdmin();
  const parsed = z.object({ number, status: z.enum(ticketStatuses) }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Estado inválido." };
  try {
    await setTicketStatus(parsed.data.number, parsed.data.status);
    await audit.log(admin.email, `ticket.status.${parsed.data.status}`, "ticket", parsed.data.number);
    refresh(parsed.data.number);
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

/** Borrador de respuesta con IA (hilo + pedidos de la clienta + políticas). Nunca se envía solo: lo revisa quien atiende. */
export async function suggestReplyAction(input: { number: string }): Promise<{ ok: true; draft: string } | { ok: false; error: string }> {
  const admin = await requireAdmin();
  const parsed = z.object({ number }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Número de consulta inválido." };
  try {
    const thread = await getThread(parsed.data.number);
    if (!thread) return { ok: false, error: "No encontramos esta consulta." };
    const orders = await loadCustomerOrders(thread.ticket.customerEmail);
    const draft = await draftAgentReply(thread, orderFacts(orders, thread.ticket.orderNumber));
    await audit.log(admin.email, "ticket.ai_draft", "ticket", parsed.data.number);
    return { ok: true, draft };
  } catch (error) {
    const result = fail(error);
    return result.ok ? { ok: false, error: GENERIC } : result;
  }
}
