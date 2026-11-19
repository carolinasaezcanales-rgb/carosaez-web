"use client";

import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Dialog } from "radix-ui";
import { OtpLogin, type LoginSuccess } from "@/components/account/otp-login";

const ease = [0.22, 1, 0.36, 1] as const;

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: (result: LoginSuccess) => void;
  initialEmail?: string;
  /** Pide el código apenas se abre (cuando la persona ya expresó que quiere crear/ingresar a su cuenta). */
  startWithCode?: boolean;
  title?: string;
  description?: string;
};

/** Ingreso con código en un diálogo: no navega, así el formulario de compra queda intacto debajo. */
export function LoginDialog({
  open,
  onOpenChange,
  onSuccess,
  initialEmail,
  startWithCode,
  title = "Ingresa con un código",
  description = "Te enviamos un código de 6 dígitos a tu correo. Sin contraseñas.",
}: Props) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-[60] bg-ink/30 backdrop-blur-[3px]"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.4, ease }}
              />
            </Dialog.Overlay>
            <Dialog.Content
              asChild
              forceMount
              onOpenAutoFocus={(event) => event.preventDefault()}
            >
              <motion.div
                data-lenis-prevent
                initial={{ opacity: 0, y: 18, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12 }}
                transition={{ duration: 0.5, ease }}
                className="fixed top-1/2 left-1/2 z-[61] max-h-[92dvh] w-[calc(100vw-1.5rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[3px] border border-line bg-cream px-6 py-9 shadow-[0_40px_90px_-40px_rgba(59,50,42,0.5)] focus:outline-none sm:px-9 sm:py-11"
              >
                <Dialog.Close
                  aria-label="Cerrar"
                  className="absolute top-3 right-3 grid size-10 place-items-center text-taupe transition-colors hover:text-ink"
                >
                  <X className="size-5" strokeWidth={1.2} />
                </Dialog.Close>
                <Dialog.Title className="text-center font-serif text-[1.75rem] leading-tight text-ink">{title}</Dialog.Title>
                <Dialog.Description className="mx-auto mt-3 mb-8 max-w-xs text-center text-[0.8125rem] leading-relaxed text-taupe">
                  {description}
                </Dialog.Description>
                <OtpLogin initialEmail={initialEmail} startWithCode={startWithCode} onSuccess={onSuccess} />
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}
