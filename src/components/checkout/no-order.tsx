import { Sparkle } from "@/components/brand/sparkle";
import { ButtonLink } from "@/components/ui/button";

export function NoOrder() {
  return (
    <div className="container-luxe flex flex-1 flex-col items-center justify-center py-24 text-center">
      <span className="grid size-20 place-items-center rounded-full border border-line">
        <Sparkle className="size-5 animate-twinkle text-gold" />
      </span>
      <h1 className="mt-8 font-serif text-display-sm text-ink">No encontramos un pedido reciente</h1>
      <p className="mt-3 max-w-md text-[0.9rem] leading-relaxed text-taupe">
        Si ya hiciste una compra, revisa tu correo: ahí está el detalle de tu pedido. Y si tienes dudas, escríbenos
        cuando quieras.
      </p>
      <ButtonLink href="/joyas" className="mt-9">
        Seguir explorando
      </ButtonLink>
    </div>
  );
}
