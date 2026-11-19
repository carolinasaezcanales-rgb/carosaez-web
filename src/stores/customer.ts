import { create } from "zustand";
import type { CustomerProfile } from "@/server/auth/customer-types";

/**
 * Estado de la sesión del comprador en el navegador (sin tokens: las cookies son httpOnly).
 * Se consulta una vez a /api/cuenta/sesion al montar la app (ver Providers) y se actualiza al ingresar/salir.
 */
type CustomerState = {
  status: "unknown" | "anon" | "auth";
  email: string | null;
  firstName: string | null;
  /** Perfil completo (datos y direcciones): solo se carga donde hace falta, p. ej. en el checkout. */
  profile: CustomerProfile | null;
  setProfile: (profile: CustomerProfile | null) => void;
  load: (force?: boolean) => Promise<void>;
  setAuthed: (email: string, firstName?: string | null) => void;
  setName: (firstName: string | null) => void;
  clear: () => void;
};

let inflight: Promise<void> | null = null;

export const useCustomer = create<CustomerState>()((set, get) => ({
  status: "unknown",
  email: null,
  firstName: null,
  profile: null,
  setProfile: (profile) => set({ profile }),
  load: (force = false) => {
    if (!force && get().status !== "unknown") return Promise.resolve();
    inflight ??= fetch("/api/cuenta/sesion", { cache: "no-store", credentials: "same-origin" })
      .then((res) => (res.ok ? res.json() : { authenticated: false }))
      .then((data: { authenticated?: boolean; email?: string; firstName?: string | null }) => {
        if (data.authenticated && data.email) set({ status: "auth", email: data.email, firstName: data.firstName ?? null });
        else set({ status: "anon", email: null, firstName: null, profile: null });
      })
      .catch(() => set({ status: "anon", email: null, firstName: null, profile: null }))
      .finally(() => {
        inflight = null;
      });
    return inflight;
  },
  setAuthed: (email, firstName = null) => set({ status: "auth", email, firstName }),
  setName: (firstName) => set({ firstName }),
  clear: () => set({ status: "anon", email: null, firstName: null, profile: null }),
}));
