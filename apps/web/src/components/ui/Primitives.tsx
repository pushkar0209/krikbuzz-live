"use client";

import React from "react";
import { motion } from "framer-motion";
import { AlertTriangle, Inbox, RefreshCw } from "lucide-react";
import { cn, getTeamPalette } from "@/lib/utils";

export function Button({
  variant = "primary",
  size = "md",
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "outline";
  size?: "sm" | "md" | "lg" | "icon";
}) {
  const variants = {
    primary:
      "bg-gradient-to-r from-[var(--accent)] to-[var(--accent-emerald)] text-[var(--accent-foreground)] font-bold hover:brightness-105 shadow-lg shadow-emerald-500/15",
    secondary:
      "bg-[var(--surface-elevated)] text-[var(--text)] border border-[var(--border)] glass-panel hover:border-[var(--accent-cyan)]/40",
    outline:
      "border border-[var(--border)] text-[var(--text)] bg-transparent hover:bg-[var(--surface-elevated)]/70",
    ghost: "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-elevated)]/60",
    danger: "bg-rose-500/15 text-rose-400 border border-rose-500/30 hover:bg-rose-500/25",
  };
  const sizes = {
    sm: "h-8 px-3 text-xs rounded-xl gap-1.5",
    md: "h-10 px-4 text-sm rounded-xl gap-2",
    lg: "h-11 px-5 text-sm rounded-2xl gap-2",
    icon: "h-9 w-9 rounded-xl justify-center",
  };
  return (
    <motion.button
      whileTap={{ scale: 0.96 }}
      transition={{ type: "spring", stiffness: 500, damping: 30 }}
      className={cn(
        "inline-flex items-center justify-center font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
        variants[variant],
        sizes[size],
        className
      )}
      {...(props as Record<string, unknown>)}
    >
      {children}
    </motion.button>
  );
}

export function Badge({
  variant = "default",
  className,
  children,
}: {
  variant?: "default" | "live" | "success" | "warning" | "danger" | "info";
  className?: string;
  children: React.ReactNode;
}) {
  const styles = {
    default: "bg-[var(--surface-elevated)] text-[var(--text-muted)] border-[var(--border)]",
    live: "bg-rose-500/15 text-rose-400 border-rose-500/30",
    success: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    warning: "bg-amber-500/15 text-amber-400 border-amber-500/30",
    danger: "bg-rose-500/15 text-rose-400 border-rose-500/30",
    info: "bg-sky-500/15 text-sky-400 border-sky-500/30",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide",
        styles[variant],
        className
      )}
    >
      {children}
    </span>
  );
}

export function LiveIndicator({ label = "LIVE", active = true }: { label?: string; active?: boolean }) {
  return (
    <Badge variant={active ? "live" : "default"}>
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          active ? "bg-rose-400 animate-pulse" : "bg-slate-400"
        )}
      />
      {label}
    </Badge>
  );
}

export function Card({
  className,
  elevated = false,
  glow = false,
  children,
}: {
  className?: string;
  elevated?: boolean;
  glow?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border glass-panel transition-all duration-200",
        elevated ? "bg-[var(--surface-elevated)]" : "bg-[var(--surface)]",
        "border-[var(--border)] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]",
        glow && "broadcast-glow",
        className
      )}
    >
      {children}
    </div>
  );
}

export function TeamCrest({ shortName, size = "md" }: { shortName: string; size?: "sm" | "md" | "lg" }) {
  const palette = getTeamPalette(shortName || "KB");
  const sizes = {
    sm: "h-7 w-7 text-[10px] rounded-lg",
    md: "h-9 w-9 text-xs rounded-xl",
    lg: "h-12 w-12 text-sm rounded-2xl",
  };
  return (
    <div
      className={cn(
        "inline-flex shrink-0 items-center justify-center border font-extrabold tracking-tight uppercase",
        palette.bg,
        palette.text,
        palette.border,
        sizes[size]
      )}
      aria-hidden="true"
    >
      {(shortName || "KB").slice(0, 3)}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "animate-pulse rounded-xl bg-[var(--surface-elevated)]/80",
        className
      )}
    />
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <Card className="flex flex-col items-center justify-center p-10 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-elevated)] text-[var(--text-muted)]">
        {icon ?? <Inbox className="h-6 w-6" />}
      </div>
      <h3 className="text-base font-bold text-[var(--text)]">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-[var(--text-muted)]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </Card>
  );
}

export function ErrorState({
  title = "Unable to load data",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <Card className="flex flex-col items-center justify-center border-rose-500/30 p-8 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-400">
        <AlertTriangle className="h-5 w-5" />
      </div>
      <h3 className="text-base font-bold">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-[var(--text-muted)]">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry} className="mt-4">
          <RefreshCw className="h-3.5 w-3.5" /> Retry
        </Button>
      )}
    </Card>
  );
}

export function StatTile({
  label,
  value,
  sublabel,
  accent,
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  accent?: "lime" | "emerald" | "amber" | "info";
}) {
  const accentColors = {
    lime: "text-[var(--accent)]",
    emerald: "text-[var(--accent-emerald)]",
    amber: "text-[var(--warning)]",
    info: "text-[var(--info)]",
  };
  return (
    <Card className="p-4">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
        {label}
      </p>
      <p className={cn("mt-1.5 text-2xl font-extrabold tabular-nums", accent ? accentColors[accent] : "text-[var(--text)]")}>
        {value}
      </p>
      {sublabel && <p className="mt-0.5 text-xs text-[var(--text-muted)]">{sublabel}</p>}
    </Card>
  );
}
