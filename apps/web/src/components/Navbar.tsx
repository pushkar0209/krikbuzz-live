"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Moon, Sun, LogOut, User as UserIcon, Search, SlidersHorizontal } from "lucide-react";
import { useAuth } from "./Providers";
import { apiFetch } from "@/lib/api";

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
  const searchRef = useRef<HTMLDivElement>(null);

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

  const navLinks = [
    { href: "/", label: "Home" },
    { href: "/matches/live", label: "Live" },
    { href: "/matches", label: "Matches" },
    { href: "/competitions", label: "Competitions" },
    { href: "/arena", label: "Arena" },
    { href: "/leaderboard", label: "Leaderboard" },
    { href: "/ai", label: "AI Studio" },
    { href: "/teams", label: "Teams" },
    { href: "/players", label: "Players" },
    ...(user?.role === "ADMIN" ? [{ href: "/admin", label: "Admin" }] : []),
  ];

  return (
    <header
      className="sticky top-0 z-40 border-b backdrop-blur-md"
      style={{
        backgroundColor: "color-mix(in srgb, var(--surface) 90%, transparent)",
        borderColor: "var(--border)",
      }}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <svg width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true">
              <rect width="36" height="36" rx="10" fill="#059669" />
              <circle cx="18" cy="18" r="9" stroke="#F59E0B" strokeWidth="2.2" />
              <path
                d="M13 13C15.5 16.5 15.5 19.5 13 23M23 13C20.5 16.5 20.5 19.5 23 23"
                stroke="#FFFFFF"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
            <div className="hidden sm:block">
              <span className="text-lg font-bold tracking-tight">
                KRIKBUZZ <span style={{ color: "var(--accent)" }}>LIVE</span>
              </span>
              <span
                className="block text-[10px] font-medium uppercase tracking-widest"
                style={{ color: "var(--text-muted)" }}
              >
                Cricket Intelligence
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            {navLinks.map((link) => {
              const active = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className="rounded-lg px-3 py-1.5 text-sm font-medium transition"
                  style={{
                    backgroundColor: active ? "var(--surface-muted)" : "transparent",
                    color: active ? "var(--accent)" : "var(--text-muted)",
                  }}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Global Quick Search */}
        <div ref={searchRef} className="relative hidden lg:block w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
            style={{ color: "var(--text-muted)" }}
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => results && setOpen(true)}
            placeholder="Quick search players, teams..."
            aria-label="Global search"
            className="w-full rounded-xl border py-1.5 pl-8 pr-3 text-xs outline-none"
            style={{
              backgroundColor: "var(--surface-muted)",
              borderColor: "var(--border)",
            }}
          />

          {open && results && (
            <div
              className="absolute left-0 right-0 top-10 z-50 max-h-96 overflow-y-auto rounded-xl border p-3 shadow-xl text-xs"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
              }}
            >
              {results.teams.length === 0 &&
              results.players.length === 0 &&
              results.matches.length === 0 ? (
                <p className="py-2 text-center" style={{ color: "var(--text-muted)" }}>
                  No results for &ldquo;{query}&rdquo;
                </p>
              ) : (
                <div className="space-y-3">
                  {results.teams.length > 0 && (
                    <div>
                      <div className="mb-1 font-semibold uppercase" style={{ color: "var(--text-muted)" }}>
                        Teams
                      </div>
                      {results.teams.map((t) => (
                        <Link
                          key={t.id}
                          href={`/teams/${t.id}`}
                          onClick={() => setOpen(false)}
                          className="block rounded-lg px-2 py-1.5 hover:opacity-80"
                          style={{ backgroundColor: "var(--surface-muted)" }}
                        >
                          {t.name} ({t.shortName})
                        </Link>
                      ))}
                    </div>
                  )}
                  {results.players.length > 0 && (
                    <div>
                      <div className="mb-1 font-semibold uppercase" style={{ color: "var(--text-muted)" }}>
                        Players
                      </div>
                      {results.players.map((p) => (
                        <Link
                          key={p.id}
                          href={`/players/${p.id}`}
                          onClick={() => setOpen(false)}
                          className="block rounded-lg px-2 py-1.5 hover:opacity-80"
                          style={{ backgroundColor: "var(--surface-muted)" }}
                        >
                          {p.name}
                        </Link>
                      ))}
                    </div>
                  )}
                  {results.matches.length > 0 && (
                    <div>
                      <div className="mb-1 font-semibold uppercase" style={{ color: "var(--text-muted)" }}>
                        Matches
                      </div>
                      {results.matches.map((m) => (
                        <Link
                          key={m.id}
                          href={`/matches/${m.id}`}
                          onClick={() => setOpen(false)}
                          className="block rounded-lg px-2 py-1.5 hover:opacity-80"
                          style={{ backgroundColor: "var(--surface-muted)" }}
                        >
                          {m.teamA.shortName} vs {m.teamB.shortName} ({m.competition.shortName})
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            className="rounded-lg border p-2 transition hover:opacity-80"
            style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-muted)" }}
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {user ? (
            <div className="flex items-center gap-2">
              <Link
                href="/onboarding"
                title="Personalize experience"
                className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition hover:opacity-80"
                style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-muted)" }}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
                <span className="hidden sm:inline">Personalize</span>
              </Link>
              <div
                className="hidden sm:flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs"
                style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-muted)" }}
              >
                <UserIcon className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
                <span className="font-medium">{user.displayName}</span>
              </div>
              <button
                type="button"
                onClick={logout}
                aria-label="Sign out"
                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition hover:opacity-80"
                style={{ borderColor: "var(--border)" }}
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="rounded-lg border px-3 py-1.5 text-xs font-medium transition hover:opacity-80"
                style={{ borderColor: "var(--border)" }}
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90"
                style={{ backgroundColor: "var(--accent)" }}
              >
                Join Free
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Navigation */}
      <div
        className="flex md:hidden items-center justify-around border-t px-2 py-1.5 text-xs"
        style={{ borderColor: "var(--border)" }}
      >
        {navLinks.map((link) => {
          const active = pathname === link.href;
          return (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-md px-2.5 py-1 font-medium"
              style={{
                color: active ? "var(--accent)" : "var(--text-muted)",
              }}
            >
              {link.label}
            </Link>
          );
        })}
      </div>
    </header>
  );
}
