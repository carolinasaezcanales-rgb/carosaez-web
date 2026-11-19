"use client";

import { ChevronDown, LogOut, UserRound } from "lucide-react";
import Link from "next/link";
import { DropdownMenu } from "radix-ui";
import { signOut } from "@/server/auth/admin-actions";

const item =
  "flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-[2px] px-2.5 text-[0.8125rem] text-ink outline-none transition-colors data-[highlighted]:bg-sand";

export function UserMenu({ email }: { email: string }) {
  const initial = email.charAt(0).toUpperCase();
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label="Menú de usuario"
        className="inline-flex h-10 items-center gap-2.5 rounded-[2px] border border-transparent pr-2 pl-1 transition-colors hover:border-line hover:bg-sand/60 data-[state=open]:border-line"
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-bronze font-serif text-[0.9375rem] text-ivory">{initial}</span>
        <span className="hidden max-w-40 truncate text-[0.8125rem] text-ink md:block">{email}</span>
        <ChevronDown className="size-3.5 text-taupe" strokeWidth={1.4} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          className="adm-pop-menu z-[90] w-60 rounded-[3px] border border-line bg-ivory p-1.5 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.4)]"
        >
          <div className="px-2.5 py-2">
            <p className="eyebrow text-[0.5625rem] text-taupe">Sesión iniciada</p>
            <p className="mt-0.5 truncate text-[0.8125rem] text-ink">{email}</p>
          </div>
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          <DropdownMenu.Item asChild>
            <Link href="/admin/cuenta" className={item}>
              <UserRound className="size-4 text-taupe" strokeWidth={1.3} /> Mi cuenta
            </Link>
          </DropdownMenu.Item>
          <form action={signOut}>
            <DropdownMenu.Item asChild>
              <button type="submit" className={item}>
                <LogOut className="size-4 text-taupe" strokeWidth={1.3} /> Cerrar sesión
              </button>
            </DropdownMenu.Item>
          </form>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
