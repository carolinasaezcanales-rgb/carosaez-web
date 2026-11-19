"use client";

import { useState } from "react";
import { saveSellerNotesAction } from "@/app/admin/(panel)/revendedoras/actions";
import { TextArea } from "@/components/admin/ui/fields";
import { Button } from "@/components/ui/button";
import { useSellerAction } from "./use-seller-action";

/** Notas internas editables de la vendedora (solo las ve el equipo). */
export function NotesEditor({ email, initial }: { email: string; initial: string }) {
  const run = useSellerAction();
  const [value, setValue] = useState(initial);
  const [saving, setSaving] = useState(false);
  const dirty = value.trim() !== initial.trim();
  return (
    <div>
      <label htmlFor="seller-notes" className="sr-only">
        Notas internas
      </label>
      <TextArea id="seller-notes" value={value} onChange={(e) => setValue(e.target.value)} placeholder="Ej.: la conocí en la feria, prefiere que le escriban por WhatsApp…" maxLength={2000} className="min-h-28" />
      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="text-[0.75rem] text-taupe">Solo las ve el equipo. No se muestran a la vendedora.</p>
        <Button
          variant="outline"
          size="sm"
          disabled={!dirty || saving}
          onClick={async () => {
            setSaving(true);
            await run(() => saveSellerNotesAction(email, value));
            setSaving(false);
          }}
        >
          {saving ? "Guardando…" : "Guardar notas"}
        </Button>
      </div>
    </div>
  );
}
