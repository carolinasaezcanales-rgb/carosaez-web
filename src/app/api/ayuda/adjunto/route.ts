import { NextResponse } from "next/server";
import { isTicketNumber } from "@/lib/support";
import { getAdminSession } from "@/server/auth/admin";
import { verifyTicketToken } from "@/server/support/access";
import { attachmentUrl } from "@/server/support/attachments";
import { getThread } from "@/server/support/repo";

/** Descarga de un adjunto de una consulta: con el enlace del ticket (clienta) o con sesión de admin. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const number = (url.searchParams.get("n") ?? "").toUpperCase();
  const key = url.searchParams.get("f") ?? "";
  if (!isTicketNumber(number) || !key) return new NextResponse("No encontrado", { status: 404 });
  const admin = await getAdminSession();
  if (!admin && !verifyTicketToken(number, url.searchParams.get("k"))) return new NextResponse("No autorizado", { status: 403 });
  const thread = await getThread(number).catch(() => null);
  const attachment = thread?.messages.flatMap((m) => m.attachments ?? []).find((a) => a.key === key);
  if (!attachment) return new NextResponse("No encontrado", { status: 404 });
  try {
    return NextResponse.redirect(await attachmentUrl(attachment), { status: 302, headers: { "Cache-Control": "no-store" } });
  } catch {
    return new NextResponse("Adjunto no disponible", { status: 404 });
  }
}
