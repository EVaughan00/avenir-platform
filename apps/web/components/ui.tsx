import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

type Variant = "primary" | "accent" | "secondary" | "ghost";
const variants: Record<Variant, string> = {
  primary: "bg-primary text-on-primary hover:opacity-90",
  accent: "bg-accent text-on-accent hover:opacity-90",
  secondary: "bg-surface text-ink border border-line-strong hover:bg-tint",
  ghost: "text-ink hover:bg-tint",
};

export function buttonClass(variant: Variant = "primary", size: "sm" | "md" | "lg" = "md") {
  return cx(
    "inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap transition disabled:opacity-50",
    size === "lg" ? "h-11 px-5 text-[15px]" : size === "md" ? "h-10 px-4 text-sm" : "h-8 px-3 text-[13px]",
    variants[variant],
  );
}

export function Button({ variant, size, busy, className, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" | "lg"; busy?: boolean }) {
  return (
    <button type="button" {...props} disabled={props.disabled || busy} className={cx(buttonClass(variant, size), className)}>
      {busy && <Spinner />}
      {children}
    </button>
  );
}

export function LinkButton({ href, variant, size, children }: { href: string; variant?: Variant; size?: "sm" | "md" | "lg"; children: ReactNode }) {
  return (
    <Link href={href} className={buttonClass(variant, size)}>
      {children}
    </Link>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <span aria-hidden className={cx("inline-block size-4 animate-spin rounded-full border-2 border-current border-r-transparent", className)} />;
}

export function Loading() {
  return (
    <div className="grid place-items-center py-16 text-muted" role="status" aria-label="Loading">
      <Spinner className="size-5" />
    </div>
  );
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="eyebrow">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function Notice({ tone = "error", children }: { tone?: "error" | "success" | "info"; children: ReactNode }) {
  if (!children) return null;
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={cx(
        "rounded-lg px-3 py-2 text-sm",
        tone === "error" && "bg-danger/10 text-danger",
        tone === "success" && "bg-success/10 text-success",
        tone === "info" && "bg-tint text-ink",
      )}
    >
      {children}
    </p>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="card px-5 py-8 text-center text-sm text-muted">{children}</div>;
}

export function Badge({ tone = "neutral", children }: { tone?: "neutral" | "accent" | "primary"; children: ReactNode }) {
  return (
    <span
      className={cx(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium",
        tone === "neutral" && "bg-tint text-muted",
        tone === "accent" && "bg-accent-soft text-ink",
        tone === "primary" && "bg-primary text-on-primary",
      )}
    >
      {children}
    </span>
  );
}

/** Previous / next week controls for date-ranged lists. */
export function WeekNav({ label, onPrev, onNext, prevDisabled }: { label: string; onPrev: () => void; onNext: () => void; prevDisabled?: boolean }) {
  return (
    <div className="flex items-center gap-1">
      <Button variant="ghost" size="sm" onClick={onPrev} disabled={prevDisabled} aria-label="Previous week">
        ←
      </Button>
      <span className="min-w-36 text-center text-sm font-medium tnum">{label}</span>
      <Button variant="ghost" size="sm" onClick={onNext} aria-label="Next week">
        →
      </Button>
    </div>
  );
}
