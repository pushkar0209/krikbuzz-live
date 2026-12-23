"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { Home, Radio, CalendarDays, Target, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/matches/live", label: "Live", icon: Radio },
  { href: "/matches", label: "Matches", icon: CalendarDays },
  { href: "/arena", label: "Arena", icon: Target },
  { href: "/ai", label: "AI", icon: Sparkles },
];

export function MobileBottomNav() {
  const pathname = usePathname();

  return (
    <div className="fixed bottom-3 inset-x-3 z-40 md:hidden pointer-events-none">
      <nav
        aria-label="Mobile navigation"
        className="pointer-events-auto mx-auto max-w-md rounded-2xl border border-[var(--border)] bg-[var(--bg-secondary)]/85 glass-panel shadow-2xl shadow-black/50"
      >
        <div className="grid grid-cols-5 h-16 px-1">
          {ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : item.href === "/matches"
                ? pathname === "/matches" ||
                  (pathname.startsWith("/matches/") && !pathname.startsWith("/matches/live"))
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "relative flex flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-semibold transition-colors",
                  active
                    ? "text-[var(--accent)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text)]"
                )}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-nav-pill"
                    transition={{ type: "spring", stiffness: 450, damping: 34 }}
                    className="absolute inset-x-2 inset-y-1.5 -z-10 rounded-xl bg-[var(--accent)]/12 border border-[var(--accent)]/25"
                  />
                )}
                <Icon className={cn("h-4 w-4 transition-transform", active && "scale-110")} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
