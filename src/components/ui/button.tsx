import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export type ButtonVariant = "primary" | "gold" | "outline" | "light" | "ghost";
export type ButtonSize = "sm" | "md" | "lg" | "icon";

const base =
  "relative isolate inline-flex shrink-0 items-center justify-center gap-3 overflow-hidden rounded-[2px] font-sans text-[0.6875rem] font-medium uppercase tracking-[0.24em] whitespace-nowrap transition-[color,border-color,opacity] duration-500 ease-luxe select-none disabled:pointer-events-none disabled:opacity-45 before:absolute before:inset-0 before:-z-10 before:origin-bottom before:scale-y-0 before:transition-transform before:duration-500 before:ease-luxe hover:before:scale-y-100 [&_svg]:size-3.5 [&_svg]:shrink-0";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-ink text-cream before:bg-bronze",
  gold: "bg-gold text-ink before:bg-gold-deep hover:text-ivory",
  outline: "border border-ink/25 text-ink before:bg-ink hover:border-ink hover:text-cream",
  light: "bg-ivory text-ink before:bg-sand",
  ghost: "text-ink before:hidden hover:text-bronze",
};

const sizes: Record<ButtonSize, string> = {
  sm: "h-10 px-5 text-[0.625rem]",
  md: "h-12 px-8",
  lg: "h-14 px-10",
  icon: "size-11 px-0 tracking-normal",
};

export function buttonStyles({
  variant = "primary",
  size = "md",
  className,
}: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {}) {
  return cn(base, variants[variant], sizes[size], className);
}

type StyleProps = { variant?: ButtonVariant; size?: ButtonSize };

export function Button({
  variant,
  size,
  className,
  type = "button",
  ...props
}: ComponentProps<"button"> & StyleProps) {
  return <button type={type} className={buttonStyles({ variant, size, className })} {...props} />;
}

export function ButtonLink({ variant, size, className, ...props }: ComponentProps<typeof Link> & StyleProps) {
  return <Link className={buttonStyles({ variant, size, className })} {...props} />;
}
