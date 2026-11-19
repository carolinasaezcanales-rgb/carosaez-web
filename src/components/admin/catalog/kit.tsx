"use client";

/**
 * Piezas de interfaz propias de catálogo y marketing (formularios densos del admin).
 * Las primitivas generales (shell, tablas, etc.) son de ADMIN-A; esto cubre lo específico de edición.
 */
import { AlertTriangle, CheckCircle2, Info, Loader2, X } from "lucide-react";
import { AlertDialog, Switch as RadixSwitch } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";
import { Badge } from "@/components/admin/ui/badge";
import { PageHeader, Panel as AdminPanel } from "@/components/admin/ui/page-header";
import { cn } from "@/lib/utils";
import { btn, type BtnVariant } from "./kit-styles";

export { btn };

export const fieldCls =
  "h-10 w-full rounded-[2px] border border-line bg-ivory px-3 text-[0.8125rem] text-ink placeholder:text-taupe/55 transition-[border-color,background-color] duration-200 hover:border-beige focus:border-gold-deep focus:outline-none aria-[invalid=true]:border-(--adm-bad) disabled:cursor-not-allowed disabled:bg-sand/60 disabled:text-taupe";

export function TextInput({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(fieldCls, className)} {...props} />;
}

export function TextArea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(fieldCls, "h-auto min-h-24 resize-y py-2.5 leading-relaxed", className)} {...props} />;
}

export function SelectInput({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <select className={cn(fieldCls, "pr-8", className)} {...props}>
      {children}
    </select>
  );
}

export function FormField({
  label,
  htmlFor,
  error,
  hint,
  required,
  className,
  children,
  aside,
}: {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: ReactNode;
  required?: boolean;
  className?: string;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <div className={className}>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <label htmlFor={htmlFor} className="eyebrow text-[0.625rem] text-taupe">
          {label}
          {required && <span className="ml-1 text-bronze">*</span>}
        </label>
        {aside}
      </div>
      {children}
      {error ? (
        <p id={htmlFor ? `${htmlFor}-error` : undefined} role="alert" className="mt-1.5 text-[0.75rem] text-(--adm-bad)">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-[0.75rem] leading-snug text-taupe/85">{hint}</p>
      ) : null}
    </div>
  );
}

export function Panel({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title?: string;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <AdminPanel title={title} description={description} action={actions} className={className} bodyClassName={bodyClassName}>
      {children}
    </AdminPanel>
  );
}

export function Toggle({
  checked,
  onCheckedChange,
  label,
  id,
  disabled,
}: {
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
  label: string;
  id?: string;
  disabled?: boolean;
}) {
  return (
    <RadixSwitch.Root
      id={id}
      checked={checked}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      aria-label={label}
      className="relative h-[22px] w-10 shrink-0 rounded-full border border-beige bg-sand transition-colors duration-300 data-[state=checked]:border-gold-deep data-[state=checked]:bg-gold disabled:opacity-50"
    >
      <RadixSwitch.Thumb className="block size-4 translate-x-[2px] rounded-full bg-ivory shadow-sm transition-transform duration-300 ease-luxe data-[state=checked]:translate-x-[20px]" />
    </RadixSwitch.Root>
  );
}

type Tone = "neutral" | "gold" | "green" | "amber" | "red" | "ink";
const badgeTone = { neutral: "neutral", gold: "gold", green: "ok", amber: "warn", red: "bad", ink: "neutral" } as const;

export function Pill({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <Badge tone={badgeTone[tone]} className={className}>
      {children}
    </Badge>
  );
}

export function Notice({
  tone = "info",
  title,
  children,
  className,
  onDismiss,
}: {
  tone?: "info" | "warn" | "error" | "success";
  title?: string;
  children?: ReactNode;
  className?: string;
  onDismiss?: () => void;
}) {
  const map = {
    info: { icon: Info, cls: "border-line bg-sand/50 text-ink" },
    warn: { icon: AlertTriangle, cls: "border-(--adm-warn)/50 bg-(--adm-warn)/12 text-ink" },
    error: { icon: AlertTriangle, cls: "border-(--adm-bad)/45 bg-(--adm-bad)/10 text-ink" },
    success: { icon: CheckCircle2, cls: "border-(--adm-ok)/45 bg-(--adm-ok)/10 text-ink" },
  }[tone];
  const Icon = map.icon;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("flex items-start gap-3 rounded-[3px] border px-4 py-3 text-[0.8125rem] leading-snug", map.cls, className)}
    >
      <Icon aria-hidden strokeWidth={1.4} className={cn("mt-0.5 size-4 shrink-0", tone === "error" && "text-(--adm-bad)", tone === "warn" && "text-(--adm-warn)", tone === "success" && "text-(--adm-ok)")} />
      <div className="min-w-0 flex-1">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className={cn(title && "mt-0.5", "opacity-90")}>{children}</div>}
      </div>
      {onDismiss && (
        <button type="button" onClick={onDismiss} aria-label="Cerrar aviso" className="-mr-1 shrink-0 opacity-60 hover:opacity-100">
          <X aria-hidden className="size-4" />
        </button>
      )}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 aria-hidden className={cn("size-4 animate-spin", className)} />;
}

export function Btn({
  variant,
  size,
  className,
  type = "button",
  loading,
  children,
  ...props
}: ComponentProps<"button"> & { variant?: BtnVariant; size?: "sm" | "md" | "icon"; loading?: boolean }) {
  return (
    <button type={type} className={btn(variant, size, className)} aria-busy={loading || undefined} {...props}>
      {loading && <Spinner className="size-3.5" />}
      {children}
    </button>
  );
}

export function EmptyBlock({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
      {icon && <div className="grid size-12 place-items-center rounded-full border border-beige text-bronze">{icon}</div>}
      <p className="font-serif text-[1.25rem] text-ink">{title}</p>
      {children && <div className="max-w-md text-[0.8125rem] text-taupe">{children}</div>}
      {action}
    </div>
  );
}

/** Título de página del admin (misma cabecera que el resto del panel). */
export const PageTitle = PageHeader;

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="animate-pulse space-y-2" aria-hidden>
      <div className="h-10 rounded-[2px] bg-sand/70" />
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-14 rounded-[2px] bg-sand/40" />
      ))}
    </div>
  );
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirmar",
  danger,
  loading,
  onConfirm,
  children,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  children?: ReactNode;
}) {
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-[90] bg-ink/45 backdrop-blur-[2px]" />
        <AlertDialog.Content className="fixed top-1/2 left-1/2 z-[91] w-[min(92vw,28rem)] -translate-x-1/2 -translate-y-1/2 rounded-[3px] border border-line bg-cream p-6 shadow-2xl">
          <AlertDialog.Title className="font-serif text-[1.375rem] leading-tight text-ink">{title}</AlertDialog.Title>
          {description && (
            <AlertDialog.Description className="mt-2 text-[0.8125rem] leading-relaxed text-taupe">{description}</AlertDialog.Description>
          )}
          {children}
          <div className="mt-6 flex justify-end gap-2">
            <AlertDialog.Cancel asChild>
              <button type="button" className={btn("ghost")}>Cancelar</button>
            </AlertDialog.Cancel>
            <button
              type="button"
              disabled={loading}
              className={btn(danger ? "danger" : "primary")}
              onClick={(e) => {
                e.preventDefault();
                onConfirm();
              }}
            >
              {loading && <Spinner className="size-3.5" />}
              {confirmLabel}
            </button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
