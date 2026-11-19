"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { OtpLogin, type LoginSuccess } from "@/components/account/otp-login";

/** Panel de la página /cuenta/ingresar: al verificar el código vuelve a `next` (o a /cuenta). */
export function LoginPanel({ next }: { next: string }) {
  const router = useRouter();
  const onSuccess = ({ isNew }: LoginSuccess) => {
    toast(isNew ? "Tu cuenta está lista. ¡Te damos la bienvenida!" : "Qué bueno verte de nuevo.");
    router.replace(next);
    router.refresh();
  };
  return <OtpLogin onSuccess={onSuccess} />;
}
