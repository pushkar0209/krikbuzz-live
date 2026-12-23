"use client";

import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Trophy } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { MatchCard, type MatchCardData } from "@/components/match/MatchCard";
import { Badge, Card, EmptyState, ErrorState, Skeleton } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface StandingRow {
  teamId: string;
  name: string;
  shortName: string;
  played: number;
  won: number;
  lost: number;
  nr: number;
  points: number;
}

export default function CompetitionDetailPage() {
  const params = useParams<{ id: string }>();
  const key = params?.id ?? "";

  const matchesQuery = useQuery({
    queryKey: ["competition", key],
    enabled: Boolean(key),
    queryFn: () =>
      apiFetch<{ matches: MatchCardData[] }>(
        `/api/matches?competition=${encodeURIComponent(key)}&limit=50`
      ),
  });

  const standingsQuery = useQuery({
    queryKey: ["competition-standings", key],
    enabled: Boolean(key),
    queryFn: () =>
      apiFetch<{
        competition: { name: string; shortName: string; format: string };
        standings: StandingRow[];
      }>(`/api/competitions/${encodeURIComponent(key)}/standings`),
  });

  const matches = matchesQuery.data?.matches ?? [];
  const standings = standingsQuery.data?.standings ?? [];

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 space-y-8">
        <div>
          <Badge variant="success">
            {standingsQuery.data?.competition.shortName ?? key.toUpperCase()}
          </Badge>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight">
            {standingsQuery.data?.competition.name ?? matches[0]?.competition.name ?? key.toUpperCase()}
          </h1>
        </div>

        {/* Verified Points Table */}
        {standings.length > 0 && (
          <Card className="overflow-hidden">
            <div className="flex items-center gap-2 border-b border-[var(--border)] px-5 py-3.5">
              <Trophy className="h-4 w-4 text-[var(--warning)]" />
              <h2 className="text-base font-bold">Points Table (Verified Results)</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-left text-xs text-[var(--text-muted)]">
                    <th className="p-3.5">#</th>
                    <th className="p-3.5">Team</th>
                    <th className="p-3.5 text-right">P</th>
                    <th className="p-3.5 text-right">W</th>
                    <th className="p-3.5 text-right">L</th>
                    <th className="p-3.5 text-right">NR</th>
                    <th className="p-3.5 text-right">Pts</th>
                  </tr>
                </thead>
                <tbody>
                  {standings.map((s, idx) => (
                    <tr key={s.teamId} className="border-b border-[var(--border)]/50">
                      <td className="p-3.5 font-bold text-[var(--text-muted)]">{idx + 1}</td>
                      <td className="p-3.5 font-semibold">
                        {s.name} <span className="text-xs text-[var(--text-muted)]">({s.shortName})</span>
                      </td>
                      <td className="p-3.5 text-right tabular-nums">{s.played}</td>
                      <td className="p-3.5 text-right tabular-nums text-[var(--accent-emerald)] font-bold">{s.won}</td>
                      <td className="p-3.5 text-right tabular-nums text-[var(--text-muted)]">{s.lost}</td>
                      <td className="p-3.5 text-right tabular-nums text-[var(--text-muted)]">{s.nr}</td>
                      <td className="p-3.5 text-right tabular-nums font-extrabold text-[var(--accent)]">{s.points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        <div className="space-y-4">
          <h2 className="text-xl font-bold">Matches</h2>
          {matchesQuery.isError ? (
            <ErrorState message="Failed to load competition matches." onRetry={() => matchesQuery.refetch()} />
          ) : matchesQuery.isLoading ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((i) => <Skeleton key={i} className="h-44" />)}
            </div>
          ) : matches.length === 0 ? (
            <EmptyState title="No matches in this competition" description="Check back later for fixtures." />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {matches.map((m) => (
                <MatchCard key={m.id} match={m} />
              ))}
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
