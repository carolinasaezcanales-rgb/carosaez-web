import { Monogram } from "@/components/brand/logo";
import { StarDivider } from "@/components/brand/sparkle";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";

/** Joya inexistente o retirada del catálogo. */
export default function ProductNotFound() {
  return (
    <section className="py-24 md:py-36">
      <Container className="flex flex-col items-center text-center">
        <Monogram className="text-[2.6rem]" />
        <p className="eyebrow mt-10 text-taupe">Joya no encontrada</p>
        <h1 className="mt-5 max-w-2xl font-serif text-display-md text-ink">
          Esta joya ya no está <em className="text-bronze">disponible</em>
        </h1>
        <StarDivider className="mt-8 w-28" />
        <p className="mt-8 max-w-md text-[0.9375rem] leading-relaxed text-taupe">
          Puede que se haya agotado o que haya cambiado de nombre. Te invitamos a descubrir el resto de nuestras joyas.
        </p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <ButtonLink href="/joyas">Ver todas las joyas</ButtonLink>
          <ButtonLink href="/colecciones" variant="outline">
            Colecciones
          </ButtonLink>
        </div>
      </Container>
    </section>
  );
}
