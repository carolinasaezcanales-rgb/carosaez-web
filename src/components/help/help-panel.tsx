"use client";

import { Mail, MessageCircle, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Dialog, Tabs } from "radix-ui";
import { WhatsAppIcon } from "@/components/icons/social";
import { HelpChat } from "@/components/help/help-chat";
import { HelpOrder } from "@/components/help/help-order";
import { HelpTicketForm } from "@/components/help/help-ticket-form";
import { LumaMark } from "@/components/help/luma-mark";
import { useAttending } from "@/components/help/use-attending";
import { RESPONSE_SLA_HOURS, type HelpTab } from "@/lib/support";
import { site, whatsappLink } from "@/lib/site";
import { cn } from "@/lib/utils";
import { useUI } from "@/stores/ui";

const ease = [0.22, 1, 0.36, 1] as const;

const tabs: { value: HelpTab; label: string }[] = [
  { value: "luma", label: "Pregúntale a Luma" },
  { value: "pedido", label: "Mi pedido" },
  { value: "escribir", label: "Escríbenos" },
];

/** Panel lateral del centro de ayuda. Se abre con useUI().openHelp(). */
export function HelpPanel() {
  const open = useUI((s) => s.helpOpen);
  const setOpen = useUI((s) => s.setHelpOpen);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-50 bg-ink/30 backdrop-blur-[3px]"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.5, ease }}
              />
            </Dialog.Overlay>
            <Dialog.Content asChild forceMount aria-describedby={undefined}>
              <motion.div
                initial={{ x: "100%" }}
                animate={{ x: 0 }}
                exit={{ x: "100%" }}
                transition={{ duration: 0.7, ease }}
                className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col bg-cream shadow-[-40px_0_90px_-50px_rgba(59,50,42,0.45)] focus:outline-none"
              >
                <HelpContent />
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

function HelpContent() {
  const tab = useUI((s) => s.helpTab);
  const setTab = useUI((s) => s.setHelpTab);
  const attending = useAttending();

  return (
    <>
      <header className="shrink-0 px-6 pt-6 pb-4 sm:px-8 sm:pt-7">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <LumaMark className="size-11" />
            <div>
              <Dialog.Title className="font-serif text-[1.65rem] leading-none text-ink">¿Te ayudamos?</Dialog.Title>
              <p className="mt-1.5 flex items-center gap-2 text-[0.75rem] text-taupe">
                <span aria-hidden className={cn("size-1.5 rounded-full", attending ? "bg-[#7fb77e]" : "bg-taupe/50")} />
                {attending ? "Atendiendo ahora" : "Fuera de horario"} · respuesta en {RESPONSE_SLA_HOURS} h hábiles
              </p>
            </div>
          </div>
          <Dialog.Close aria-label="Cerrar ayuda" className="-mr-2 grid size-10 place-items-center rounded-full text-ink transition-colors hover:text-bronze">
            <X className="size-5" strokeWidth={1.2} />
          </Dialog.Close>
        </div>
      </header>

      <Tabs.Root value={tab} onValueChange={(value) => setTab(value as HelpTab)} className="flex min-h-0 flex-1 flex-col">
        <Tabs.List aria-label="Secciones de ayuda" className="relative mx-6 flex shrink-0 gap-1 border-b border-line sm:mx-8">
          {tabs.map((item) => (
            <Tabs.Trigger
              key={item.value}
              value={item.value}
              className="group relative -mb-px flex h-11 flex-1 items-center justify-center px-1 text-[0.75rem] font-medium tracking-[0.04em] text-taupe transition-colors duration-500 ease-luxe hover:text-ink data-[state=active]:text-ink"
            >
              {item.label}
              {tab === item.value && (
                <motion.span layoutId="help-tab-underline" aria-hidden className="absolute inset-x-1 bottom-0 h-px bg-ink" transition={{ duration: 0.45, ease }} />
              )}
            </Tabs.Trigger>
          ))}
        </Tabs.List>

        <div data-lenis-prevent className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
          <Tabs.Content value="luma" className="flex min-h-0 flex-1 flex-col focus:outline-none data-[state=inactive]:hidden">
            <HelpChat />
          </Tabs.Content>
          <Tabs.Content value="pedido" className="px-6 py-6 focus:outline-none sm:px-8">
            <HelpOrder />
          </Tabs.Content>
          <Tabs.Content value="escribir" className="px-6 py-6 focus:outline-none sm:px-8">
            <HelpTicketForm />
          </Tabs.Content>
        </div>
      </Tabs.Root>

      <footer className="shrink-0 border-t border-line bg-sand/60 px-6 py-4 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-[0.75rem] text-taupe">
          <a href={whatsappLink("Hola Caro Sáez, tengo una consulta")} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-ink transition-colors hover:text-bronze">
            <WhatsAppIcon /> WhatsApp
          </a>
          <a href={`mailto:${site.email}`} className="inline-flex items-center gap-2 text-ink transition-colors hover:text-bronze">
            <Mail className="size-3.5" strokeWidth={1.3} /> {site.email}
          </a>
          <span className="inline-flex items-center gap-2">
            <MessageCircle className="size-3.5" strokeWidth={1.3} /> {site.hours}
          </span>
        </div>
      </footer>
    </>
  );
}
