"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Trophy, Medal } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/components/Providers";
import { Badge, Button, Card, EmptyState, ErrorState, Skeleton } from "@/components/ui/Primitives";

interface LeaderRow {
  rank: number;
  userId: string;
  username: string;
  displayName: string;
  points: number;
  totalPredictions: number;
  correctPredictions?: number;
  accuracy?: number;
}

export default function LeaderboardPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<"global" | "demo">("global");

  const query = useQuery({
    queryKey: ["leaderboard", tab],
    queryFn: () =>
      apiFetch<{ leaderboard: LeaderRow[] }>(
        tab === "global" ? "/api/leaderboard/global" : "/api/matches/demo/leaderboard"
      ),
  });

  const rows = query.data?.leaderboard ?? [];
  const topThree = rows.slice(0, 3);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
              <Trophy className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight">Fan Leaderboard</h1>
              <p className="text-sm text-[var(--text-muted)]">
                Rankings derived from verified prediction settlements
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant={tab === "global" ? "primary" : "outline"} onClick={() => setTab("global")}>
              Global Standings
            </Button>
            <Button size="sm" variant={tab === "demo" ? "primary" : "outline"} onClick={() => setTab("demo")}>
              Live Demo Match
            </Button>
          </div>
        </div>

        {query.isError ? (
          <ErrorState message="Failed to load leaderboard." onRetry={() => query.refetch()} />
        ) : query.isLoading ? (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              {[1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)}
            </div>
            <Skeleton className="h-64" />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            title="No leaderboard entries yet"
            description="Lock predictions in the Live Match Centre to earn points and climb the rankings."
          />
        ) : (
          <>
            {topThree.length > 0 && (
              <div className="grid gap-4 sm:grid-cols-3">
                {topThree.map((r) => (
                  <Card
                    key={r.userId}
                    elevated={r.rank === 1}
                    className={`p-5 ${r.rank === 1 ? "border-amber-500/40" : ""}`}
                  >
                    <div className="flex items-center justify-between">
                      <Badge variant={r.rank === 1 ? "warning" : "default"}>
                        <Medal className="h-3 w-3" /> Rank #{r.rank}
                      </Badge>
                      <span className="text-xl font-extrabold tabular-nums text-[var(--accent)]">
                        {r.points} pts
                      </span>
                    </div>
                    <p className="mt-3 font-bold text-base truncate">{r.displayName}</p>
                    <p className="text-xs text-[var(--text-muted)]">@{r.username} • {r.totalPredictions} predictions</p>
                  </Card>
                ))}
              </div>
            )}

            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-left text-xs text-[var(--text-muted)]">
                      <th className="p-4">Rank</th>
                      <th className="p-4">Fan</th>
                      <th className="p-4 text-right">Predictions</th>
                      {tab === "demo" && <th className="p-4 text-right">Accuracy</th>}
                      <th className="p-4 text-right">Points</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => {
                      const isMe = user?.id === r.userId;
                      return (
                        <tr
                          key={r.userId}
                          className={`border-b border-[var(--border)]/50 ${
                            isMe ? "bg-[var(--accent)]/10" : ""
                          }`}
                        >
                          <td className="p-4 font-extrabold tabular-nums text-[var(--warning)]">#{r.rank}</td>
                          <td className="p-4">
                            <span className="font-semibold">{r.displayName}</span>
                            {isMe && <Badge variant="success" className="ml-2">You</Badge>}
                            <span className="ml-2 text-xs text-[var(--text-muted)]">@{r.username}</span>
                          </td>
                          <td className="p-4 text-right tabular-nums text-[var(--text-muted)]">{r.totalPredictions}</td>
                          {tab === "demo" && (
                            <td className="p-4 text-right tabular-nums text-[var(--text-muted)]">
                              {r.accuracy ?? 0}%
                            </td>
                          )}
                          <td className="p-4 text-right font-extrabold tabular-nums text-[var(--accent-emerald)]">
                            {r.points}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
