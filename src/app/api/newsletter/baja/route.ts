import { NextResponse, type NextRequest } from "next/server";
import { unsubscribeEmail } from "@/server/mail/subscribers-store";
import { verifyUnsubscribeToken } from "@/server/mail/tokens";
import { unsubscribeByToken } from "@/server/repos/subscribers";
import { serverEnv } from "@/server/env";

/**
 * Baja en un clic (RFC 8058, List-Unsubscribe-Post). Los clientes de correo hacen POST sin Origin,
 * por eso la autorización es el token firmado, no la cabecera Origin.
 */
export async function POST(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") ?? "";
  try {
    const email = verifyUnsubscribeToken(token);
    if (email) await unsubscribeEmail(email);
    else if (!(await unsubscribeByToken(token))) return NextResponse.json({ ok: false, error: "Token inválido" }, { status: 400 });
  } catch (error) {
    console.error("[baja] error:", (error as Error).message);
    return NextResponse.json({ ok: false, error: "Error al procesar la baja" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

/** Un GET (clic en un enlace, previsualizadores) nunca da de baja: lleva a la página de confirmación. */
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token");
  const target = new URL("/baja", serverEnv.appUrl);
  if (token) target.searchParams.set("token", token);
  return NextResponse.redirect(target, 303);
}
