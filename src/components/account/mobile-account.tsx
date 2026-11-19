"use client";

import { LogOut, MapPin, Package, User } from "lucide-react";
import Link from "next/link";
import { useSignOut } from "@/components/account/use-sign-out";
import { useCustomer } from "@/stores/customer";

/** Bloque de cuenta del menú móvil: ingresar o, con sesión, accesos a pedidos, datos y salir. */
export function MobileAccount({ onNavigate }: { onNavigate: () => void }) {
  const status = useCustomer((state) => state.status);
  const email = useCustomer((state) => state.email);
  const firstName = useCustomer((state) => state.firstName);
  const { signOut } = useSignOut(onNavigate);

  if (status !== "auth") {
    return (
      <Link
        href="/cuenta/ingresar"
        onClick={onNavigate}
        className="flex items-center gap-3 border-y border-line py-4 text-ink"
      >
        <User className="size-5 text-bronze" strokeWidth={1.2} />
        <span className="flex-1">
          <span className="block font-serif text-[1.25rem] leading-tight">Ingresar</span>
          <span className="block text-[0.6875rem] text-taupe">Con un código a tu correo, sin contraseña</span>
        </span>
      </Link>
    );
  }

  const link = "flex items-center gap-3 py-2.5 text-[0.9375rem] text-ink";
  return (
    <div className="border-y border-line py-5">
      <p className="eyebrow text-[0.5625rem] text-taupe">Mi cuenta</p>
      <p className="mt-1.5 truncate font-serif text-[1.35rem] text-ink">{firstName ? `Hola, ${firstName}` : "Hola"}</p>
      <p className="truncate text-[0.6875rem] text-taupe">{email}</p>
      <div className="mt-3">
        <Link href="/cuenta/pedidos" onClick={onNavigate} className={link}>
          <Package className="size-4 text-taupe" strokeWidth={1.2} /> Mis pedidos
        </Link>
        <Link href="/cuenta/direcciones" onClick={onNavigate} className={link}>
          <MapPin className="size-4 text-taupe" strokeWidth={1.2} /> Mis direcciones
        </Link>
        <Link href="/cuenta/datos" onClick={onNavigate} className={link}>
          <User className="size-4 text-taupe" strokeWidth={1.2} /> Mis datos
        </Link>
        <button type="button" onClick={signOut} className={`${link} w-full`}>
          <LogOut className="size-4 text-taupe" strokeWidth={1.2} /> Salir
        </button>
      </div>
    </div>
  );
}
