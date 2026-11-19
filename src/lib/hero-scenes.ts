/**
 * Videos de la portada, subidos al bucket de medios y servidos por CloudFront (`<MEDIA_BASE_URL>/hero/…`).
 * Cada clip es de 10 s, sin audio, en loop sin costura; el primer cuadro coincide con la foto fija de su escena.
 * Para agregar o cambiar uno: `scripts/branding/hero-video-upload.mts` imprime las claves nuevas (llevan huella del contenido).
 */
export type HeroVideoKeys = {
  /** MP4 H.264 720 × 900 (respaldo universal). */
  mp4: string;
  /** WebM VP9, más liviano en navegadores modernos. */
  webm: string;
  /** MP4 540 × 676 para pantallas angostas (≈ 0,4 MB). */
  mobile: string;
};

export const heroVideos = {
  "corazon-de-miel": {
    mp4: "hero/corazon-de-miel-720-48e8d58656.mp4",
    webm: "hero/corazon-de-miel-720-0e59411781.webm",
    mobile: "hero/corazon-de-miel-540-d623f6aca1.mp4",
  },
  "gota-aurora": {
    mp4: "hero/gota-aurora-720-58c34dc2a5.mp4",
    webm: "hero/gota-aurora-720-82ac5f8439.webm",
    mobile: "hero/gota-aurora-540-7ee95dfafb.mp4",
  },
} as const satisfies Record<string, HeroVideoKeys>;

export type HeroVideoId = keyof typeof heroVideos;
