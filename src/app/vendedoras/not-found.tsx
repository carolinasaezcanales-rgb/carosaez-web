import { BigLink } from "@/components/vendedoras/ui";

export default function SellersNotFound() {
  return (
    <main id="contenido" className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-5 px-5 py-16 text-center">
      <p className="eyebrow text-[0.8125rem] text-bronze">Vendedoras Caro Sáez</p>
      <h1 className="font-serif text-[2rem] leading-tight text-ink">No encontramos esta página</h1>
      <p className="text-[1.0625rem] leading-relaxed text-ink/80">Puede que el enlace esté vencido o mal copiado. Si necesitas uno nuevo, escríbenos por WhatsApp y te ayudamos.</p>
      <BigLink href="/vendedoras">Ir al inicio de vendedoras</BigLink>
    </main>
  );
}
