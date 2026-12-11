// Mapa tipado de la fotografía de marca.
// Para reemplazar una foto basta con sobrescribir el archivo en src/assets/photos/ manteniendo su nombre.
import type { StaticImageData } from "next/image";

import heroMain from "@/assets/photos/hero-main.jpg";
import heroPortrait from "@/assets/photos/hero-portrait.jpg";
import heroEscena2 from "@/assets/photos/hero-escena-2.jpg";
import heroCaja from "@/assets/photos/hero-caja.jpg";
import navidadCaja from "@/assets/photos/navidad-caja.jpg";
import collectionEsencia from "@/assets/photos/collection-esencia.jpg";
import collectionLuz from "@/assets/photos/collection-luz.jpg";
import collectionMomentos from "@/assets/photos/collection-momentos.jpg";
import categoryAros from "@/assets/photos/category-aros.jpg";
import categoryCollares from "@/assets/photos/category-collares.jpg";
import categoryPulseras from "@/assets/photos/category-pulseras.jpg";
import categoryAnillos from "@/assets/photos/category-anillos.jpg";
import categorySets from "@/assets/photos/category-sets.jpg";
import editorialStory from "@/assets/photos/editorial-story.jpg";
import editorialPackaging from "@/assets/photos/editorial-packaging.jpg";
import editorialCraft from "@/assets/photos/editorial-craft.jpg";
import editorialSpotlight from "@/assets/photos/editorial-spotlight.jpg";
import editorialCare from "@/assets/photos/editorial-care.jpg";
import editorialTexture from "@/assets/photos/editorial-texture.jpg";
import lifestyle1 from "@/assets/photos/lifestyle-1.jpg";
import lifestyle2 from "@/assets/photos/lifestyle-2.jpg";
import lifestyle3 from "@/assets/photos/lifestyle-3.jpg";
import lifestyle4 from "@/assets/photos/lifestyle-4.jpg";
import lifestyle5 from "@/assets/photos/lifestyle-5.jpg";
import lifestyle6 from "@/assets/photos/lifestyle-6.jpg";
import social1 from "@/assets/photos/social-1.jpg";
import social2 from "@/assets/photos/social-2.jpg";
import social3 from "@/assets/photos/social-3.jpg";
import social4 from "@/assets/photos/social-4.jpg";
import social5 from "@/assets/photos/social-5.jpg";
import social6 from "@/assets/photos/social-6.jpg";
import collarPuntoDeLuz1 from "@/assets/photos/collar-punto-de-luz-1.jpg";
import collarPuntoDeLuz2 from "@/assets/photos/collar-punto-de-luz-2.jpg";
import arosGotaDeLuz1 from "@/assets/photos/aros-gota-de-luz-1.jpg";
import arosGotaDeLuz2 from "@/assets/photos/aros-gota-de-luz-2.jpg";
import anilloHalo1 from "@/assets/photos/anillo-halo-1.jpg";
import anilloHalo2 from "@/assets/photos/anillo-halo-2.jpg";
import pulseraRiviere1 from "@/assets/photos/pulsera-riviere-1.jpg";
import pulseraRiviere2 from "@/assets/photos/pulsera-riviere-2.jpg";
import collarEstrellaDelNorte1 from "@/assets/photos/collar-estrella-del-norte-1.jpg";
import collarEstrellaDelNorte2 from "@/assets/photos/collar-estrella-del-norte-2.jpg";
import argollasLuna1 from "@/assets/photos/argollas-luna-1.jpg";
import argollasLuna2 from "@/assets/photos/argollas-luna-2.jpg";
import collarPerlaSerena1 from "@/assets/photos/collar-perla-serena-1.jpg";
import collarPerlaSerena2 from "@/assets/photos/collar-perla-serena-2.jpg";
import anilloPromesa1 from "@/assets/photos/anillo-promesa-1.jpg";
import anilloPromesa2 from "@/assets/photos/anillo-promesa-2.jpg";
import argollasEsencia1 from "@/assets/photos/argollas-esencia-1.jpg";
import argollasEsencia2 from "@/assets/photos/argollas-esencia-2.jpg";
import argollasMini1 from "@/assets/photos/argollas-mini-1.jpg";
import argollasMini2 from "@/assets/photos/argollas-mini-2.jpg";
import collarEslabon1 from "@/assets/photos/collar-eslabon-1.jpg";
import collarEslabon2 from "@/assets/photos/collar-eslabon-2.jpg";
import pulseraEslabon1 from "@/assets/photos/pulsera-eslabon-1.jpg";
import pulseraEslabon2 from "@/assets/photos/pulsera-eslabon-2.jpg";
import anilloTrenza1 from "@/assets/photos/anillo-trenza-1.jpg";
import anilloTrenza2 from "@/assets/photos/anillo-trenza-2.jpg";
import trioAnillosEsencia1 from "@/assets/photos/trio-anillos-esencia-1.jpg";
import trioAnillosEsencia2 from "@/assets/photos/trio-anillos-esencia-2.jpg";
import collarInicial1 from "@/assets/photos/collar-inicial-1.jpg";
import collarInicial2 from "@/assets/photos/collar-inicial-2.jpg";
import pulseraDestellos1 from "@/assets/photos/pulsera-destellos-1.jpg";
import pulseraDestellos2 from "@/assets/photos/pulsera-destellos-2.jpg";
import arosPerla1 from "@/assets/photos/aros-perla-1.jpg";
import arosPerla2 from "@/assets/photos/aros-perla-2.jpg";
import collarCorazon1 from "@/assets/photos/collar-corazon-1.jpg";
import collarCorazon2 from "@/assets/photos/collar-corazon-2.jpg";
import pulseraCorazon1 from "@/assets/photos/pulsera-corazon-1.jpg";
import pulseraCorazon2 from "@/assets/photos/pulsera-corazon-2.jpg";
import setCorazon1 from "@/assets/photos/set-corazon-1.jpg";
import setCorazon2 from "@/assets/photos/set-corazon-2.jpg";
import setLuz1 from "@/assets/photos/set-luz-1.jpg";
import setLuz2 from "@/assets/photos/set-luz-2.jpg";
import setArgollasTrio1 from "@/assets/photos/set-argollas-trio-1.jpg";
import setArgollasTrio2 from "@/assets/photos/set-argollas-trio-2.jpg";
import cajaRegaloEstrella1 from "@/assets/photos/caja-regalo-estrella-1.jpg";
import cajaRegaloEstrella2 from "@/assets/photos/caja-regalo-estrella-2.jpg";
import arosCorazon1 from "@/assets/photos/aros-corazon-1.jpg";
import arosCorazon2 from "@/assets/photos/aros-corazon-2.jpg";

export const photos = {
  heroMain,
  heroPortrait,
  heroEscena2,
  /** La caja oficial (funda + cajón + sobre) con el Collar Corazón de Miel, en luz cálida sobre fondo oscuro. */
  heroCaja,
  /** Campaña de Navidad: la misma caja con pino, esferas doradas y cinta burdeo (Nano Banana 3, scripts/imagegen/navidad.mts). */
  navidadCaja,
  collectionEsencia,
  collectionLuz,
  collectionMomentos,
  categoryAros,
  categoryCollares,
  categoryPulseras,
  categoryAnillos,
  categorySets,
  editorialStory,
  editorialPackaging,
  editorialCraft,
  editorialSpotlight,
  editorialCare,
  editorialTexture,
  lifestyle: [lifestyle1, lifestyle2, lifestyle3, lifestyle4, lifestyle5, lifestyle6],
  /** Mosaico de Instagram: fotos de marca con el empaque (1 y 4 van como tesela grande). */
  social: [social1, social2, social3, social4, social5, social6],
} as const;

export const productPhotos = {
  "collar-punto-de-luz": [collarPuntoDeLuz1, collarPuntoDeLuz2],
  "aros-gota-de-luz": [arosGotaDeLuz1, arosGotaDeLuz2],
  "anillo-halo": [anilloHalo1, anilloHalo2],
  "pulsera-riviere": [pulseraRiviere1, pulseraRiviere2],
  "collar-estrella-del-norte": [collarEstrellaDelNorte1, collarEstrellaDelNorte2],
  "argollas-luna": [argollasLuna1, argollasLuna2],
  "collar-perla-serena": [collarPerlaSerena1, collarPerlaSerena2],
  "anillo-promesa": [anilloPromesa1, anilloPromesa2],
  "argollas-esencia": [argollasEsencia1, argollasEsencia2],
  "argollas-mini": [argollasMini1, argollasMini2],
  "collar-eslabon": [collarEslabon1, collarEslabon2],
  "pulsera-eslabon": [pulseraEslabon1, pulseraEslabon2],
  "anillo-trenza": [anilloTrenza1, anilloTrenza2],
  "trio-anillos-esencia": [trioAnillosEsencia1, trioAnillosEsencia2],
  "collar-inicial": [collarInicial1, collarInicial2],
  "pulsera-destellos": [pulseraDestellos1, pulseraDestellos2],
  "aros-perla": [arosPerla1, arosPerla2],
  "collar-corazon": [collarCorazon1, collarCorazon2],
  "pulsera-corazon": [pulseraCorazon1, pulseraCorazon2],
  "set-corazon": [setCorazon1, setCorazon2],
  "set-luz": [setLuz1, setLuz2],
  "set-argollas-trio": [setArgollasTrio1, setArgollasTrio2],
  "caja-regalo-estrella": [cajaRegaloEstrella1, cajaRegaloEstrella2],
  "aros-corazon": [arosCorazon1, arosCorazon2],
} as const satisfies Record<string, readonly [StaticImageData, StaticImageData]>;

export type ProductPhotoSlug = keyof typeof productPhotos;

/** Fotos de producto por nombre de archivo (`<slug>-1.jpg`), para claves de imagen `static:<archivo>`. */
export const productPhotoByFile: Record<string, StaticImageData> = {};
for (const [slug, pair] of Object.entries(productPhotos)) {
  pair.forEach((image, index) => {
    productPhotoByFile[`${slug}-${index + 1}.jpg`] = image;
    productPhotoByFile[`${slug}-${index + 1}`] = image;
  });
}
