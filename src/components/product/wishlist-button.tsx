"use client";

import { Heart } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useWishlist } from "@/stores/wishlist";

export function WishlistButton({
  slug,
  name,
  className,
  variant = "floating",
}: {
  slug: string;
  name: string;
  className?: string;
  variant?: "floating" | "outline";
}) {
  const router = useRouter();
  const saved = useWishlist((state) => state.slugs.includes(slug));
  const toggle = useWishlist((state) => state.toggle);

  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={saved ? `Quitar ${name} de favoritos` : `Guardar ${name} en favoritos`}
      onClick={() => {
        const nowSaved = toggle(slug);
        toast(nowSaved ? "Guardado en tus favoritos" : "Eliminado de tus favoritos", {
          action: nowSaved ? { label: "Ver", onClick: () => router.push("/favoritos") } : undefined,
        });
      }}
      className={cn(
        "grid place-items-center text-ink transition-colors duration-300 hover:text-bronze",
        variant === "floating"
          ? "size-9 rounded-full bg-ivory/80 backdrop-blur-md hover:bg-ivory"
          : "size-12 rounded-[2px] border border-line hover:border-ink/40",
        className,
      )}
    >
      <motion.span
        key={saved ? "on" : "off"}
        initial={{ scale: 0.6 }}
        animate={{ scale: 1 }}
        transition={{ type: "spring", stiffness: 520, damping: 16 }}
        className="grid place-items-center"
      >
        <Heart
          className={cn("size-4", saved && "fill-bronze text-bronze")}
          strokeWidth={1.3}
        />
      </motion.span>
    </button>
  );
}
