"use client";

import { Camera, ImagePlus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { resizeImage } from "./image-resize";

export type LumaPhoto = { blob: Blob; url: string };

/** Paso 1: foto opcional (cámara o galería) con vista previa; se redimensiona en el navegador. */
export function PhotoStep({ photo, onChange }: { photo: LumaPhoto | null; onChange: (photo: LumaPhoto | null) => void }) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const urlRef = useRef<string | null>(null);

  useEffect(() => {
    urlRef.current = photo?.url ?? null;
  }, [photo]);
  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  const remove = () => {
    if (photo) URL.revokeObjectURL(photo.url);
    onChange(null);
    setError(undefined);
  };

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError(undefined);
    if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type) && file.type !== "") {
      setError("Usa una foto en formato JPG, PNG o WebP.");
      return;
    }
    setBusy(true);
    try {
      const blob = await resizeImage(file);
      if (photo) URL.revokeObjectURL(photo.url);
      onChange({ blob, url: URL.createObjectURL(blob) });
    } catch {
      setError("No pudimos leer esa foto. Prueba con otra o sigue sin foto.");
    } finally {
      setBusy(false);
      if (cameraRef.current) cameraRef.current.value = "";
      if (galleryRef.current) galleryRef.current.value = "";
    }
  };

  return (
    <div>
      <input ref={cameraRef} type="file" accept="image/*" capture="user" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => pick(e.target.files?.[0])} />
      <input ref={galleryRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => pick(e.target.files?.[0])} />

      {photo ? (
        <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
          {/* eslint-disable-next-line @next/next/no-img-element -- vista previa local (blob:) */}
          <img src={photo.url} alt="Vista previa de tu foto" className="aspect-[4/5] w-44 rounded-[3px] bg-sand object-cover" />
          <div className="text-center sm:pt-2 sm:text-left">
            <p className="font-serif text-[1.125rem] text-ink">Foto lista</p>
            <p className="mt-1.5 max-w-xs text-[0.875rem] leading-relaxed text-taupe">
              Luma la mira solo para elegir colores y estilo. No se guarda.
            </p>
            <Button variant="outline" size="sm" onClick={remove} className="mt-5">
              <X strokeWidth={1.3} />
              Quitar foto
            </Button>
          </div>
        </div>
      ) : (
        <div className="rounded-[3px] border border-dashed border-beige bg-ivory/60 px-5 py-9 text-center">
          <p className="font-serif text-[1.125rem] text-ink">Una foto ayuda, pero no es obligatoria</p>
          <p className="mx-auto mt-2 max-w-sm text-[0.875rem] leading-relaxed text-taupe">
            Puede ser tuya o de quien recibirá la joya. Luma se fija en colores, cabello y vestimenta.
          </p>
          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <Button variant="primary" onClick={() => cameraRef.current?.click()} disabled={busy}>
              <Camera strokeWidth={1.3} />
              Tomar una foto
            </Button>
            <Button variant="outline" onClick={() => galleryRef.current?.click()} disabled={busy}>
              <ImagePlus strokeWidth={1.3} />
              Elegir de la galería
            </Button>
          </div>
          {busy && <p className="mt-4 text-[0.8125rem] text-taupe">Preparando tu foto…</p>}
        </div>
      )}
      {error && (
        <p role="alert" className="mt-3 text-[0.8125rem] text-[#a2533f]">
          {error}
        </p>
      )}
    </div>
  );
}
