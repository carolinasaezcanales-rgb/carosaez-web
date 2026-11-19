import { AccountNav } from "@/components/account/account-nav";
import { Container } from "@/components/ui/container";
import { requireCustomer } from "@/server/auth/customer";
import { getCustomer } from "@/server/repos/customers";

/** Marco de /cuenta: exige sesión (lee cookies, por eso siempre va bajo <Suspense>) y muestra saludo + navegación. */
export async function AccountShell({ children }: { children: React.ReactNode }) {
  const session = await requireCustomer();
  const customer = await getCustomer(session.email).catch(() => null);
  const name = customer?.firstName?.trim();

  return (
    <Container className="pt-10 pb-24 md:pt-16 md:pb-32">
      <header className="mb-10 md:mb-14">
        <p className="eyebrow text-taupe">Mi cuenta</p>
        <h1 className="mt-4 font-serif text-display-md text-ink">{name ? <>Hola, <em className="text-bronze">{name}</em></> : <>Tu <em className="text-bronze">cuenta</em></>}</h1>
        <p className="mt-2 text-[0.8125rem] text-taupe">{session.email}</p>
      </header>
      <AccountNav />
      <div className="pt-10 md:pt-12">{children}</div>
    </Container>
  );
}
