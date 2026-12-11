import type { StaticImageData } from "next/image";
import type { CampaignTheme } from "@/lib/campaign";
import { photos } from "@/lib/images";

/**
 * Estética de cada campaña en un solo lugar: portada, barra superior, cinta y pegatinas leen de aquí.
 * Las clases van completas (literales) para que Tailwind las encuentre al compilar.
 */
type ThemeStyles = {
  /** Fondo de la portada (capa decorativa detrás del mensaje). */
  heroBackdrop: string;
  /** Color sólido de la portada (debajo del fondo, y para el fundido de la foto). */
  heroBase: string;
  /** Fundido de la foto hacia el mensaje (arriba en teléfono, a la izquierda en escritorio). */
  showcaseFade: string;
  /** Foto de la caja junto al mensaje. */
  showcase: { src: StaticImageData; alt: string; position: string };
  /** Barra superior. */
  bar: string;
  /** Cinta animada bajo la portada. */
  ribbon: string;
  ribbonSparkle: string;
  /** Pegatina redonda sobre las fotos de producto. */
  sticker: string;
  /** Etiqueta «−20 %» sobre fotos. */
  tagSolid: string;
  /** Copos de nieve sobre la portada. */
  snow: boolean;
};

export const campaignThemes: Record<CampaignTheme, ThemeStyles> = {
  "black-friday": {
    heroBase: "bg-ink",
    heroBackdrop:
      "bg-[radial-gradient(70%_90%_at_18%_8%,rgba(201,169,100,0.2),transparent_62%),radial-gradient(60%_80%_at_0%_100%,rgba(135,103,74,0.3),transparent_66%),linear-gradient(180deg,#2a221c_0%,#1c1612_100%)]",
    showcaseFade:
      "bg-gradient-to-b from-[#1e1813] to-transparent lg:bg-gradient-to-r lg:from-[#201a15] lg:via-[#201a15]/55",
    showcase: {
      src: photos.heroCaja,
      alt: "La caja Caro Sáez: funda marfil con el logo en dorado, el cajón abierto con el Collar Corazón de Miel sobre terciopelo negro y el sobre de gamuza al lado",
      position: "object-[50%_42%]",
    },
    bar: "bg-ink",
    ribbon: "bg-gold text-ink",
    ribbonSparkle: "text-ink/70",
    sticker:
      "bg-ink text-gold-light shadow-[0_10px_22px_-10px_rgba(0,0,0,0.75),inset_0_0_0_3px_var(--color-ink),inset_0_0_0_4px_rgba(201,169,100,0.85)]",
    tagSolid: "bg-ink text-gold-light",
    snow: false,
  },
  navidad: {
    heroBase: "bg-[#0f261d]",
    heroBackdrop:
      "bg-[radial-gradient(70%_90%_at_18%_8%,rgba(201,169,100,0.18),transparent_62%),radial-gradient(55%_75%_at_0%_100%,rgba(122,28,40,0.38),transparent_68%),linear-gradient(180deg,#14302a_0%,#0c1f18_100%)]",
    showcaseFade:
      "bg-gradient-to-b from-[#12291f] to-transparent lg:bg-gradient-to-r lg:from-[#0f241b] lg:via-[#0f241b]/55",
    showcase: {
      src: photos.navidadCaja,
      alt: "La caja Caro Sáez abierta con el Collar Corazón de Miel sobre terciopelo negro, junto a su sobre de gamuza, ramas de pino, esferas doradas, frutos rojos y una cinta burdeo",
      position: "object-[50%_45%]",
    },
    bar: "bg-[#7a1c28]",
    ribbon: "bg-[#0f261d] text-gold-light",
    ribbonSparkle: "text-gold",
    sticker:
      "bg-[#7a1c28] text-cream shadow-[0_10px_22px_-10px_rgba(0,0,0,0.75),inset_0_0_0_3px_#7a1c28,inset_0_0_0_4px_rgba(232,211,160,0.9)]",
    tagSolid: "bg-[#7a1c28] text-cream",
    snow: true,
  },
};

export const campaignTheme = (theme: CampaignTheme) => campaignThemes[theme];
