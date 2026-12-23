"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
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
    <nav
      aria-label="Mobile navigation"
      className="fixed bottom-0 inset-x-0 z-40 border-t border-[var(--border)] bg-[var(--bg-secondary)]/95 backdrop-blur-md md:hidden"
    >
      <div className="grid grid-cols-5 h-16">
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
                "relative flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors",
                active
                  ? "text-[var(--accent)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text)]"
              )}
            >
              {active && (
                <span className="absolute top-0 h-0.5 w-8 rounded-full bg-[var(--accent)]" />
              )}
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
