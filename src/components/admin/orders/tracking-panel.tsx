"use client";

import { Loader2, RefreshCw } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/components/admin/ui/format";
import { refreshTracking, type TrackingInfo } from "@/server/admin/order-actions";

export function TrackingPanel({ orderNumber, disabled }: { orderNumber: string; disabled?: boolean }) {
  const [pending, setPending] = useState(false);
  const [info, setInfo] = useState<TrackingInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <Button
        variant="outline"
        size="sm"
        className="h-9"
        disabled={disabled || pending}
        onClick={async () => {
          setPending(true);
          setError(null);
          const res = await refreshTracking(orderNumber);
          setPending(false);
          if (res.ok && res.tracking) setInfo(res.tracking);
          else setError(res.error ?? "No pudimos consultar el seguimiento.");
        }}
      >
        {pending ? <Loader2 className="animate-spin" /> : <RefreshCw />} Consultar seguimiento
      </Button>
      <div aria-live="polite">
        {error && <p role="alert" className="mt-3 text-[0.8125rem] text-(--adm-bad)">{error}</p>}
        {info && (
          <div className="mt-3 text-[0.8125rem]">
            <p className="font-medium text-ink">{info.status}</p>
            {info.events.length > 0 && (
              <ol className="mt-2 space-y-1.5 border-l border-line pl-3.5">
                {info.events.map((e, i) => (
                  <li key={i} className="text-taupe">
                    {e.at && <span className="tnum mr-2 text-[0.75rem]">{formatDate(e.at)}</span>}
                    {e.text}
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
