"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FormField, TextArea, TextInput } from "@/components/admin/ui/fields";
import { addTimelineNote, saveInternalNote } from "@/server/admin/order-actions";
import { useRunner } from "./order-actions";

export function OrderNotes({ orderNumber, initial }: { orderNumber: string; initial: string }) {
  const run = useRunner();
  const [notes, setNotes] = useState(initial);
  const [entry, setEntry] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="space-y-5">
      <FormField label="Notas internas" htmlFor="notes" hint="Solo las ve el equipo. No se envían a la clienta.">
        <TextArea id="notes" value={notes} maxLength={4000} onChange={(e) => setNotes(e.target.value)} />
      </FormField>
      <Button
        size="sm"
        variant="outline"
        disabled={busy || notes === initial}
        onClick={async () => {
          setBusy(true);
          await run(() => saveInternalNote(orderNumber, notes));
          setBusy(false);
        }}
      >
        Guardar notas
      </Button>
      <form
        className="flex items-end gap-2 border-t border-line pt-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!entry.trim()) return toast.error("Escribe la nota.");
          if (await run(() => addTimelineNote(orderNumber, entry))) setEntry("");
        }}
      >
        <FormField label="Agregar al historial" htmlFor="entry" className="flex-1">
          <TextInput id="entry" value={entry} onChange={(e) => setEntry(e.target.value)} maxLength={500} placeholder="Ej. Llamé a la clienta, confirma dirección" />
        </FormField>
        <Button type="submit" size="sm" variant="outline">Agregar</Button>
      </form>
    </div>
  );
}
