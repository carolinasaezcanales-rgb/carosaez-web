import Image, { type StaticImageData } from "next/image";
import blueExpress from "@/assets/couriers/blue-express.svg";
import chilexpress from "@/assets/couriers/chilexpress.svg";
import starken from "@/assets/couriers/starken.png";
import { collectCourierName, type CollectCourier } from "@/lib/shipping-collect";
import { cn } from "@/lib/utils";

/**
 * Logos oficiales de los couriers (archivos de chilexpress.cl, blue.cl y starken.cl, sin modificar salvo el recorte
 * del margen del de Starken). Se sirven tal cual, sin el optimizador de imágenes.
 */
const logos: Record<CollectCourier, { src: StaticImageData; size: string }> = {
  chilexpress: { src: chilexpress as StaticImageData, size: "max-h-[1.3rem]" },
  starken: { src: starken, size: "max-h-[1.75rem]" },
  bluex: { src: blueExpress as StaticImageData, size: "max-h-[2.7rem]" },
};

export function CourierLogo({ id, className }: { id: CollectCourier; className?: string }) {
  const logo = logos[id];
  return (
    <Image
      src={logo.src}
      alt={collectCourierName(id)}
      unoptimized
      draggable={false}
      className={cn("block h-auto w-auto max-w-[88%] shrink-0 select-none", logo.size, className)}
    />
  );
}
