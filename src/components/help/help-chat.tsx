"use client";

import { ArrowUp, RotateCcw } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { LumaMark } from "@/components/help/luma-mark";
import { askHelpAction } from "@/lib/actions/support";
import { quickQuestions } from "@/lib/support";
import { cn } from "@/lib/utils";
import { useUI } from "@/stores/ui";

const ease = [0.22, 1, 0.36, 1] as const;
const STORAGE = "cs-ayuda-chat";
const MAX_TURNS = 14;

export type ChatTurn = { role: "clienta" | "luma"; text: string; escalate?: boolean; lookupOrder?: boolean; error?: boolean };

const GREETING: ChatTurn = {
  role: "luma",
  text: "Hola, soy Luma. Te ayudo con envíos, cambios, materiales, tallas y cuidados de tus joyas. ¿Qué necesitas?",
};

function readStored(): ChatTurn[] {
  try {
    const raw = sessionStorage.getItem(STORAGE);
    const parsed = raw ? (JSON.parse(raw) as ChatTurn[]) : [];
    return Array.isArray(parsed) && parsed.length ? parsed : [];
  } catch {
    return [];
  }
}
function store(turns: ChatTurn[]) {
  try {
    sessionStorage.setItem(STORAGE, JSON.stringify(turns));
  } catch {
    /* almacenamiento no disponible: la conversación vive solo en memoria */
  }
}
/** Conversación en texto para adjuntarla a una consulta (sin el saludo ni los errores). */
export function transcriptOf(turns: ChatTurn[]) {
  return turns.filter((t) => !t.error && t.text !== GREETING.text).map((t) => ({ role: t.role, text: t.text }));
}
/** Transcripción guardada en esta pestaña del navegador (para adjuntarla al pasar de Luma a una consulta). */
export function readTranscript() {
  return transcriptOf(readStored());
}

export function HelpChat() {
  // El panel solo se monta en el navegador: leer el almacenamiento al iniciar no desajusta la hidratación.
  const [turns, setTurns] = useState<ChatTurn[]>(() => {
    const stored = readStored();
    return stored.length ? stored : [GREETING];
  });
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const openHelp = useUI((s) => s.openHelp);
  const setTab = useUI((s) => s.setHelpTab);

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTo({ top: list.scrollHeight, behavior: "smooth" });
  }, [turns, pending]);

  const userTurns = turns.filter((t) => t.role === "clienta").length;
  const fresh = userTurns === 0;

  const send = async (raw: string) => {
    const question = raw.trim();
    if (!question || pending) return;
    const history = transcriptOf(turns).slice(-MAX_TURNS);
    const next: ChatTurn[] = [...turns, { role: "clienta", text: question }];
    setTurns(next);
    store(next);
    setDraft("");
    setPending(true);
    const result = await askHelpAction({ question, history });
    const reply: ChatTurn = result.ok
      ? { role: "luma", text: result.answer, escalate: result.escalate, lookupOrder: result.lookupOrder }
      : { role: "luma", text: result.error, escalate: true, error: true };
    const done = [...next, reply];
    setTurns(done);
    store(done);
    setPending(false);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const reset = () => {
    setTurns([GREETING]);
    store([]);
    setDraft("");
    inputRef.current?.focus();
  };

  const escalate = () => {
    const lastQuestion = [...turns].reverse().find((t) => t.role === "clienta")?.text ?? "";
    openHelp("escribir", { message: lastQuestion, fromLuma: true });
  };

  const onKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void send(draft);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto px-6 pt-6 pb-4 sm:px-8">
        <ol className="flex flex-col gap-4">
          <AnimatePresence initial={false}>
            {turns.map((turn, index) => (
              <motion.li
                key={`${index}-${turn.role}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease }}
                className={cn("flex items-end gap-2.5", turn.role === "clienta" ? "justify-end" : "justify-start")}
              >
                {turn.role === "luma" && <LumaMark className="mb-0.5 size-7" />}
                <div className={cn("max-w-[85%]", turn.role === "clienta" && "text-right")}>
                  <div
                    className={cn(
                      "inline-block rounded-[14px] px-4 py-3 text-left text-[0.9rem] leading-relaxed whitespace-pre-wrap",
                      turn.role === "clienta" ? "rounded-br-[4px] bg-ink text-cream" : "rounded-bl-[4px] border border-line bg-ivory text-ink",
                      turn.error && "border-dashed",
                    )}
                  >
                    {turn.text}
                  </div>
                  {turn.role === "luma" && (turn.escalate || turn.lookupOrder) && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {turn.lookupOrder && (
                        <button type="button" onClick={() => setTab("pedido")} className="eyebrow rounded-full border border-ink/20 px-3.5 py-2 text-[0.5625rem] text-ink transition-colors hover:border-ink hover:bg-ink hover:text-cream">
                          Ver mi pedido
                        </button>
                      )}
                      {turn.escalate && (
                        <button type="button" onClick={escalate} className="eyebrow rounded-full bg-gold px-3.5 py-2 text-[0.5625rem] text-ink transition-colors hover:bg-gold-deep hover:text-cream">
                          Escribirle a Caro
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
          {pending && (
            <li className="flex items-end gap-2.5">
              <LumaMark className="mb-0.5 size-7" />
              <div aria-label="Luma está escribiendo" role="status" className="inline-flex items-center gap-1 rounded-[14px] rounded-bl-[4px] border border-line bg-ivory px-4 py-3.5">
                {[0, 1, 2].map((i) => (
                  <motion.span
                    key={i}
                    className="block size-1.5 rounded-full bg-taupe/70"
                    animate={{ opacity: [0.3, 1, 0.3], y: [0, -2, 0] }}
                    transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.18, ease: "easeInOut" }}
                  />
                ))}
              </div>
            </li>
          )}
        </ol>

        {fresh && !pending && (
          <div className="mt-6">
            <p className="eyebrow text-[0.5625rem] text-taupe">Preguntas frecuentes</p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {quickQuestions.map((q) => (
                <li key={q}>
                  <button
                    type="button"
                    onClick={() => void send(q)}
                    className="rounded-full border border-line bg-ivory px-3.5 py-2 text-left text-[0.8125rem] text-ink transition-colors duration-500 ease-luxe hover:border-ink/40 hover:bg-sand"
                  >
                    {q}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-line px-6 py-4 sm:px-8">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void send(draft);
          }}
          className="flex items-end gap-2 rounded-[14px] border border-line bg-ivory p-1.5 pl-4 transition-colors focus-within:border-ink/40"
        >
          <textarea
            ref={inputRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value.slice(0, 600))}
            onKeyDown={onKey}
            rows={1}
            placeholder="Escribe tu pregunta…"
            aria-label="Tu pregunta para Luma"
            className="max-h-28 min-h-[2.25rem] flex-1 resize-none bg-transparent py-1.5 text-[0.9rem] leading-relaxed text-ink placeholder:text-taupe/70 focus:outline-none"
            style={{ fieldSizing: "content" } as React.CSSProperties}
          />
          <button
            type="submit"
            disabled={pending || !draft.trim()}
            aria-label="Enviar"
            className="grid size-9 shrink-0 place-items-center rounded-full bg-ink text-cream transition-[background-color,opacity] duration-500 ease-luxe hover:bg-bronze disabled:opacity-35"
          >
            <ArrowUp className="size-4" strokeWidth={1.6} />
          </button>
        </form>
        <div className="mt-2.5 flex items-center justify-between gap-4 text-[0.6875rem] text-taupe">
          <span>Luma responde con la información oficial de la tienda. Para tu pedido o un caso puntual, Caro te atiende.</span>
          {!fresh && (
            <button type="button" onClick={reset} className="inline-flex shrink-0 items-center gap-1.5 text-taupe transition-colors hover:text-ink">
              <RotateCcw className="size-3" strokeWidth={1.4} /> Nueva
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
