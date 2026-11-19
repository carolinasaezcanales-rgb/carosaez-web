"use client";

import { useState, useTransition } from "react";
import { sendTestMail } from "./actions";

type Item = {
  kind: string;
  label: string;
  audience: string;
  description: string;
  subject: string;
  html: string;
  text: string;
};

const devices = { desktop: 680, mobile: 390 } as const;

export function CorreosViewer({ items }: { items: Item[] }) {
  const [kind, setKind] = useState(items[0]?.kind ?? "");
  const [device, setDevice] = useState<keyof typeof devices>("desktop");
  const [tab, setTab] = useState<"html" | "text">("html");
  const [status, setStatus] = useState<string>("");
  const [pending, start] = useTransition();
  const item = items.find((i) => i.kind === kind) ?? items[0];
  if (!item) return null;

  const send = () =>
    start(async () => {
      setStatus("Enviando…");
      const r = await sendTestMail(item.kind);
      setStatus(r.ok ? `Enviado a peter@neuramorphic.ai (id ${r.id ?? "—"})` : `Error: ${r.error}`);
    });

  const tabBtn = (active: boolean) =>
    `px-3 py-1.5 text-[0.7rem] uppercase tracking-[0.18em] border ${active ? "border-ink bg-ink text-cream" : "border-line text-taupe hover:text-ink"}`;

  return (
    <div className="flex min-h-dvh bg-sand text-ink">
      <aside className="w-72 shrink-0 border-r border-line bg-cream p-5">
        <p className="eyebrow text-taupe">Solo local</p>
        <h1 className="mt-2 font-serif text-2xl">Correos de <em className="text-bronze">Caro Sáez</em></h1>
        <ul className="mt-6 space-y-1">
          {items.map((i) => (
            <li key={i.kind}>
              <button
                type="button"
                onClick={() => {
                  setKind(i.kind);
                  setStatus("");
                }}
                className={`w-full px-3 py-2.5 text-left text-[0.85rem] transition-colors ${i.kind === kind ? "bg-ivory shadow-[inset_2px_0_0_var(--color-gold)]" : "hover:bg-ivory/60"}`}
              >
                <span className="block">{i.label}</span>
                <span className="block text-[0.65rem] uppercase tracking-[0.16em] text-taupe">
                  {i.kind} · {i.audience}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </aside>
      <main className="min-w-0 flex-1 p-6">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate font-serif text-lg">{item.subject}</p>
            <p className="text-[0.8rem] text-taupe">{item.description}</p>
          </div>
          <div className="flex gap-1">
            <button type="button" className={tabBtn(device === "desktop")} onClick={() => setDevice("desktop")}>Escritorio</button>
            <button type="button" className={tabBtn(device === "mobile")} onClick={() => setDevice("mobile")}>Móvil</button>
          </div>
          <div className="flex gap-1">
            <button type="button" className={tabBtn(tab === "html")} onClick={() => setTab("html")}>HTML</button>
            <button type="button" className={tabBtn(tab === "text")} onClick={() => setTab("text")}>Texto</button>
          </div>
          <button
            type="button"
            onClick={send}
            disabled={pending}
            className="bg-ink px-4 py-2 text-[0.7rem] uppercase tracking-[0.18em] text-cream disabled:opacity-50"
          >
            Enviarme una prueba
          </button>
        </div>
        {status && <p className="mb-3 text-[0.8rem] text-bronze" role="status">{status}</p>}
        {tab === "html" ? (
          <div className="flex justify-center">
            <iframe
              key={`${item.kind}-${device}`}
              title={item.label}
              srcDoc={item.html}
              style={{ width: devices[device], maxWidth: "100%" }}
              className="h-[calc(100dvh-9rem)] border border-line bg-white shadow-sm"
            />
          </div>
        ) : (
          <pre className="mx-auto max-w-3xl overflow-auto whitespace-pre-wrap border border-line bg-ivory p-6 font-mono text-[0.8rem] leading-relaxed">
            {item.text}
          </pre>
        )}
      </main>
    </div>
  );
}
