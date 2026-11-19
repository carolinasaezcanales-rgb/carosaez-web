import { NextResponse } from "next/server";
import { getCustomerSession } from "@/server/auth/customer";
import { getCustomer } from "@/server/repos/customers";

/**
 * Estado de la sesión del comprador para el header y el checkout (componentes cliente).
 * Al ejecutarse aquí, un ID token vencido se renueva y la cookie se reescribe (en Server Components no se puede).
 */
export async function GET() {
  const headers = { "Cache-Control": "no-store, private" };
  try {
    const session = await getCustomerSession();
    if (!session) return NextResponse.json({ authenticated: false }, { headers });
    const customer = await getCustomer(session.email).catch(() => null);
    return NextResponse.json(
      { authenticated: true, email: session.email, firstName: customer?.firstName ?? null },
      { headers },
    );
  } catch {
    return NextResponse.json({ authenticated: false }, { headers });
  }
}
