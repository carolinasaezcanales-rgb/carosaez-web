"use client";

import { LogOut, MapPin, Package, User, UserRound } from "lucide-react";
import Link from "next/link";
import { DropdownMenu } from "radix-ui";
import { useSignOut } from "@/components/account/use-sign-out";
import { cn } from "@/lib/utils";
import { useCustomer } from "@/stores/customer";

const itemClass =
  "flex cursor-pointer items-center gap-3 rounded-[2px] px-3 py-2.5 text-[0.8125rem] text-ink outline-none transition-colors data-[highlighted]:bg-sand data-[highlighted]:text-bronze";

/** Ícono de cuenta del header: sin sesión lleva a ingresar; con sesión abre el menú de la cuenta. */
export function AccountButton({ className }: { className?: string }) {
  const status = useCustomer((state) => state.status);
  const email = useCustomer((state) => state.email);
  const firstName = useCustomer((state) => state.firstName);
  const { signOut } = useSignOut();
  const base = cn("relative grid size-10 place-items-center text-ink transition-colors hover:text-bronze", className);

  if (status !== "auth") {
    return (
      <Link href="/cuenta/ingresar" aria-label="Ingresar a mi cuenta" className={base}>
        <User className="size-[1.15rem]" strokeWidth={1.25} />
      </Link>
    );
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger aria-label="Mi cuenta" className={base}>
        <UserRound className="size-[1.15rem]" strokeWidth={1.25} />
        <span aria-hidden className="absolute top-2.5 right-2 size-1.5 rounded-full bg-gold" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={10}
          className="z-[60] w-60 rounded-[3px] border border-line bg-ivory p-1.5 shadow-[0_24px_60px_-28px_rgba(59,50,42,0.4)]"
        >
          <div className="px-3 pt-2.5 pb-3">
            <p className="eyebrow text-[0.5625rem] text-taupe">Mi cuenta</p>
            <p className="mt-1.5 truncate font-serif text-[1.05rem] text-ink">{firstName ? `Hola, ${firstName}` : "Hola"}</p>
            <p className="truncate text-[0.6875rem] text-taupe">{email}</p>
          </div>
          <DropdownMenu.Separator className="mx-1 my-1 h-px bg-line" />
          <DropdownMenu.Item asChild className={itemClass}>
            <Link href="/cuenta/pedidos">
              <Package className="size-4 text-taupe" strokeWidth={1.2} /> Mis pedidos
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild className={itemClass}>
            <Link href="/cuenta/datos">
              <User className="size-4 text-taupe" strokeWidth={1.2} /> Mis datos
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild className={itemClass}>
            <Link href="/cuenta/direcciones">
              <MapPin className="size-4 text-taupe" strokeWidth={1.2} /> Mis direcciones
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="mx-1 my-1 h-px bg-line" />
          <DropdownMenu.Item className={itemClass} onSelect={signOut}>
            <LogOut className="size-4 text-taupe" strokeWidth={1.2} /> Salir
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
