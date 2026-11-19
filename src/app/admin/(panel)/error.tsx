"use client";

import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorNotice } from "@/components/admin/ui/empty-state";

export default function PanelError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-xl py-16">
      <ErrorNotice
        title="Algo salió mal en esta sección"
        description={
          <>
            Intenta de nuevo. Si persiste, avisa con este código: <code className="text-ink">{error.digest ?? "sin código"}</code>
          </>
        }
        action={
          <Button size="sm" variant="outline" onClick={reset}>
            <RotateCcw /> Reintentar
          </Button>
        }
      />
    </div>
  );
}
