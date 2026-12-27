"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Moon,
  Sun,
  LogOut,
  User as UserIcon,
  Search,
  Bell,
  Menu,
  X,
  Radio,
  Shield,
} from "lucide-react";
import { useAuth } from "./Providers";
import { apiFetch } from "@/lib/api";
import { cn } from "@/lib/utils";
import { MobileBottomNav } from "./layout/MobileBottomNav";

interface SearchResults {
  teams: Array<{ id: string; name: string; shortName: string }>;
  players: Array<{ id: string; name: string }>;
  competitions: Array<{ id: string; key: string; name: string; shortName: string }>;
  matches: Array<{
    id: string;
    teamA: { shortName: string };
    teamB: { shortName: string };
    competition: { shortName: string };
  }>;
}

export function Navbar() {
  const pathname = usePathname();
  const { user, theme, toggleTheme, logout } = useAuth();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults | null>(null);
  const [open, setOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
      } else if (e.key === "Escape") {
        setCmdOpen(false);
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults(null);
      return;
    }
    const t = setTimeout(() => {
      apiFetch<SearchResults>(`/api/v1/search?q=${encodeURIComponent(trimmed)}`)
        .then((res) => {
          setResults(res);
          setOpen(true);
        })
        .catch(() => {});
    }, 220);
    return () => clearTimeout(t);
  }, [query]);

  const primaryLinks = [
    { href: "/", label: "Home" },
    { href: "/matches/live", label: "Live", live: true },
    { href: "/matches", label: "Matches" },
    { href: "/competitions", label: "Competitions" },
    { href: "/arena", label: "Arena" },
    { href: "/leaderboard", label: "Leaderboard" },
    { href: "/ai", label: "AI" },
    { href: "/teams", label: "Teams" },
    { href: "/players", label: "Players" },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--bg-secondary)]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-5 min-w-0">
            <Link href="/" className="flex items-center gap-2.5 shrink-0">
              <svg width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true">
                <rect width="36" height="36" rx="10" fill="#059669" />
                <circle cx="18" cy="18" r="9" stroke="#B7F34A" strokeWidth="2.2" />
                <path
                  d="M13 13C15.5 16.5 15.5 19.5 13 23M23 13C20.5 16.5 20.5 19.5 23 23"
                  stroke="#FFFFFF"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
              <div>
                <span className="text-base sm:text-lg font-extrabold tracking-tight text-[var(--text)]">
                  KRIKBUZZ <span className="text-[var(--accent)]">LIVE</span>
                </span>
                <span className="hidden sm:block text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
                  Cricket Intelligence
                </span>
              </div>
            </Link>

            <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-0.5 shrink-0">
              {primaryLinks.map((link) => {
                const active =
                  link.href === "/"
                    ? pathname === "/"
                    : link.href === "/matches"
                    ? pathname === "/matches" ||
                      (pathname.startsWith("/matches/") && !pathname.startsWith("/matches/live"))
                    : pathname.startsWith(link.href);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1 rounded-xl px-2 py-1.5 text-xs font-semibold transition-colors",
                      active
                        ? "bg-[var(--surface-elevated)] text-[var(--accent)]"
                        : "text-[var(--text-muted)] hover:bg-[var(--surface-elevated)]/60 hover:text-[var(--text)]"
                    )}
                  >
                    {link.live && <Radio className="h-3 w-3 text-rose-400 animate-pulse" />}
                    {link.label}
                  </Link>
                );
              })}
              {user?.role === "ADMIN" && (
                <Link
                  href="/admin"
                  className={cn(
                    "inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-colors",
                    pathname.startsWith("/admin")
                      ? "bg-[var(--surface-elevated)] text-[var(--accent)]"
                      : "text-amber-400 hover:bg-[var(--surface-elevated)]/60"
                  )}
                >
                  <Shield className="h-3 w-3" /> Admin
                </Link>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              aria-label="Open global search"
              className="inline-flex h-9 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs text-[var(--text-muted)] hover:border-[var(--accent)] hover:text-[var(--text)] cursor-pointer"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden 2xl:inline">Search...</span>
              <kbd className="hidden xl:inline rounded bg-[var(--surface-elevated)] px-1.5 py-0.5 text-[10px] font-mono">
                ⌘K
              </kbd>
            </button>

            <Link
              href="/notifications"
              aria-label="Notifications"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]"
            >
              <Bell className="h-4 w-4" />
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {user ? (
              <div className="hidden sm:flex items-center gap-1.5">
                <Link
                  href="/profile"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold hover:border-[var(--accent)]"
                >
                  <UserIcon className="h-3.5 w-3.5 text-[var(--accent)]" />
                  <span className="max-w-[90px] truncate">{user.displayName}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => logout()}
                  aria-label="Sign out"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-rose-400 cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="hidden sm:flex items-center gap-2">
                <Link
                  href={pathname && !["/login", "/signup", "/register"].includes(pathname) ? `/login?next=${encodeURIComponent(pathname)}` : "/login"}
                  className="inline-flex h-9 items-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-semibold transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--accent)] hover:text-[var(--accent)] hover:bg-[var(--surface-elevated)]"
                >
                  Sign in
                </Link>
                <Link
                  href={pathname && !["/login", "/signup", "/register"].includes(pathname) ? `/signup?next=${encodeURIComponent(pathname)}` : "/signup"}
                  className="inline-flex h-9 items-center rounded-xl bg-[var(--accent)] px-3.5 text-xs font-bold text-[var(--accent-foreground)] transition-all duration-200 hover:-translate-y-0.5 hover:brightness-110 hover:shadow-md hover:shadow-[var(--accent)]/25"
                >
                  Sign up
                </Link>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle menu"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] lg:hidden cursor-pointer"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile / Tablet Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-[var(--border)] bg-[var(--bg-secondary)] px-4 py-4 lg:hidden space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {primaryLinks.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold"
                >
                  {l.label}
                </Link>
              ))}
              <Link
                href="/data-quality"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold"
              >
                Data Quality
              </Link>
              {user?.role === "ADMIN" && (
                <Link
                  href="/admin"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-400"
                >
                  Admin
                </Link>
              )}
            </div>
            <div className="flex items-center gap-2 pt-2 border-t border-[var(--border)]">
              {user ? (
                <>
                  <Link
                    href="/profile"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex-1 rounded-xl border border-[var(--border)] py-2 text-center text-xs font-semibold"
                  >
                    Profile ({user.displayName})
                  </Link>
                  <button
                    onClick={() => {
                      logout();
                      setMobileMenuOpen(false);
                    }}
                    className="rounded-xl border border-rose-500/30 px-4 py-2 text-xs font-semibold text-rose-400"
                  >
                    Log out
                  </button>
                </>
              ) : (
                <>
                  <Link
                    href={pathname && !["/login", "/signup", "/register"].includes(pathname) ? `/login?next=${encodeURIComponent(pathname)}` : "/login"}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] py-2 text-center text-xs font-semibold transition-all duration-200 hover:border-[var(--accent)] hover:text-[var(--accent)]"
                  >
                    Sign in
                  </Link>
                  <Link
                    href={pathname && !["/login", "/signup", "/register"].includes(pathname) ? `/signup?next=${encodeURIComponent(pathname)}` : "/signup"}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex-1 rounded-xl bg-[var(--accent)] py-2 text-center text-xs font-bold text-[var(--accent-foreground)] transition-all duration-200 hover:brightness-110"
                  >
                    Sign up
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Global Command Search Modal (Ctrl+K) */}
      {cmdOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Global cricket search"
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 backdrop-blur-sm px-4 pt-20"
          onClick={() => setCmdOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-4 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--text-muted)]" />
              <input
                autoFocus
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search players, teams, competitions, or matches..."
                className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-10 pr-10 text-sm outline-none focus:border-[var(--accent)]"
              />
              <button
                type="button"
                onClick={() => setCmdOpen(false)}
                aria-label="Close search"
                className="absolute right-3 text-[var(--text-muted)] hover:text-[var(--text)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {results ? (
              <div className="max-h-80 overflow-y-auto space-y-3 text-xs">
                {results.players.length > 0 && (
                  <div>
                    <p className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      Players
                    </p>
                    {results.players.slice(0, 5).map((p) => (
                      <Link
                        key={p.id}
                        href={`/players/${p.id}`}
                        onClick={() => setCmdOpen(false)}
                        className="block rounded-lg px-2.5 py-2 font-medium hover:bg-[var(--surface)]"
                      >
                        {p.name}
                      </Link>
                    ))}
                  </div>
                )}
                {results.teams.length > 0 && (
                  <div>
                    <p className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      Teams
                    </p>
                    {results.teams.slice(0, 5).map((t) => (
                      <Link
                        key={t.id}
                        href={`/teams/${t.id}`}
                        onClick={() => setCmdOpen(false)}
                        className="block rounded-lg px-2.5 py-2 font-medium hover:bg-[var(--surface)]"
                      >
                        {t.name} ({t.shortName})
                      </Link>
                    ))}
                  </div>
                )}
                {results.competitions.length > 0 && (
                  <div>
                    <p className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      Competitions
                    </p>
                    {results.competitions.slice(0, 4).map((c) => (
                      <Link
                        key={c.id}
                        href={`/competitions/${c.key}`}
                        onClick={() => setCmdOpen(false)}
                        className="block rounded-lg px-2.5 py-2 font-medium hover:bg-[var(--surface)]"
                      >
                        {c.name} ({c.shortName})
                      </Link>
                    ))}
                  </div>
                )}
                {results.matches.length > 0 && (
                  <div>
                    <p className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      Matches
                    </p>
                    {results.matches.slice(0, 5).map((m) => (
                      <Link
                        key={m.id}
                        href={`/matches/${m.id}`}
                        onClick={() => setCmdOpen(false)}
                        className="block rounded-lg px-2.5 py-2 font-medium hover:bg-[var(--surface)]"
                      >
                        {m.teamA.shortName} vs {m.teamB.shortName} • {m.competition.shortName}
                      </Link>
                    ))}
                  </div>
                )}
                {results.players.length === 0 &&
                  results.teams.length === 0 &&
                  results.competitions.length === 0 &&
                  results.matches.length === 0 && (
                    <p className="px-2 py-4 text-center text-[var(--text-muted)]">
                      No results found for "{query}".
                    </p>
                  )}
              </div>
            ) : (
              <p className="px-2 py-2 text-xs text-[var(--text-muted)]">
                Type at least 2 characters to search 42+ matches, 549+ players, and 51+ teams.
              </p>
            )}
          </div>
        </div>
      )}

      <MobileBottomNav />
    </>
  );
}
