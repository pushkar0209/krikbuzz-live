"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, ChevronLeft, ChevronRight } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { MatchCard, type MatchCardData } from "@/components/match/MatchCard";
import {
  Button,
  EmptyState,
  ErrorState,
  Skeleton,
} from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface Competition {
  id: string;
  key: string;
  name: string;
  shortName: string;
}

export default function MatchesPage() {
  const [statusFilter, setStatusFilter] = useState("");
  const [formatFilter, setFormatFilter] = useState("");
  const [compFilter, setCompFilter] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const compsQuery = useQuery({
    queryKey: ["competitions"],
    queryFn: () => apiFetch<{ competitions: Competition[] }>("/api/competitions"),
  });

  const matchesQuery = useQuery({
    queryKey: ["matches-dir", statusFilter, formatFilter, compFilter, search, page],
    queryFn: () => {
      const params = new URLSearchParams({ limit: "18", page: String(page) });
      if (statusFilter) params.set("status", statusFilter);
      if (formatFilter) params.set("format", formatFilter);
      if (compFilter) params.set("competition", compFilter);
      if (search.trim()) params.set("q", search.trim());
      return apiFetch<{
        matches: MatchCardData[];
        pagination: { page: number; total: number; totalPages: number };
      }>(`/api/matches?${params.toString()}`);
    },
  });

  const matches = matchesQuery.data?.matches ?? [];
  const pagination = matchesQuery.data?.pagination;

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 space-y-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight">Match Centre</h1>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Live simulations, upcoming fixtures, and verified Cricsheet historical matches.
            </p>
          </div>
          <div className="relative w-full md:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search team, venue, tournament..."
              aria-label="Search matches"
              className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] pl-9 pr-3 text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center gap-2">
          {["", "LIVE", "UPCOMING", "COMPLETED"].map((s) => (
            <Button
              key={s || "ALL"}
              size="sm"
              variant={statusFilter === s ? "primary" : "outline"}
              onClick={() => {
                setStatusFilter(s);
                setPage(1);
              }}
            >
              {s || "All Statuses"}
            </Button>
          ))}
          <div className="h-5 w-px bg-[var(--border)] mx-1 hidden sm:block" />
          {["", "T20", "ODI", "TEST"].map((f) => (
            <Button
              key={f || "ALL_FMT"}
              size="sm"
              variant={formatFilter === f ? "secondary" : "ghost"}
              onClick={() => {
                setFormatFilter(f);
                setPage(1);
              }}
            >
              {f || "All Formats"}
            </Button>
          ))}
          <select
            value={compFilter}
            onChange={(e) => {
              setCompFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by competition"
            className="h-8 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-medium outline-none"
          >
            <option value="">All Competitions</option>
            {(compsQuery.data?.competitions ?? []).map((c) => (
              <option key={c.id} value={c.key}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {matchesQuery.isError ? (
          <ErrorState message="Failed to load matches." onRetry={() => matchesQuery.refetch()} />
        ) : matchesQuery.isLoading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Skeleton key={i} className="h-44" />
            ))}
          </div>
        ) : matches.length === 0 ? (
          <EmptyState
            title="No matches found"
            description="Adjust your status, format, or competition filters to see more matches."
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setStatusFilter("");
                  setFormatFilter("");
                  setCompFilter("");
                  setSearch("");
                  setPage(1);
                }}
              >
                Reset Filters
              </Button>
            }
          />
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {matches.map((m) => (
                <MatchCard key={m.id} match={m} />
              ))}
            </div>

            {pagination && pagination.totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-[var(--border)] pt-4">
                <span className="text-xs text-[var(--text-muted)]">
                  Page {pagination.page} of {pagination.totalPages} ({pagination.total} matches)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-4 w-4" /> Prev
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={page >= pagination.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
