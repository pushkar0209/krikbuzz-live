"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Radio,
  Sparkles,
  Target,
  Trophy,
  TrendingUp,
  CalendarDays,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { MatchCard, type MatchCardData } from "@/components/match/MatchCard";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LiveIndicator,
  Skeleton,
  StatTile,
  TeamCrest,
} from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/components/Providers";

interface Competition {
  id: string;
  key: string;
  name: string;
  shortName: string;
  format: string;
  _count: { matches: number };
}

interface PlayerLeader {
  id: string;
  name: string;
  stat: {
    matches: number;
    runs: number;
    strikeRate: number | null;
    wickets: number;
    economyRate: number | null;
  };
}

interface LeaderRow {
  rank: number;
  userId: string;
  displayName: string;
  username: string;
  points: number;
}

export default function HomePage() {
  const { user, accessToken } = useAuth();
  const [format, setFormat] = useState("");

  const liveQuery = useQuery({
    queryKey: ["matches", "LIVE"],
    queryFn: () => apiFetch<{ matches: MatchCardData[] }>("/api/matches?status=LIVE&limit=6"),
    refetchInterval: 10_000,
  });

  const upcomingQuery = useQuery({
    queryKey: ["matches", "UPCOMING"],
    queryFn: () => apiFetch<{ matches: MatchCardData[] }>("/api/matches?status=UPCOMING&limit=4"),
  });

  const completedQuery = useQuery({
    queryKey: ["matches", "COMPLETED", format],
    queryFn: () =>
      apiFetch<{ matches: MatchCardData[] }>(
        `/api/matches?status=COMPLETED&limit=6${format ? `&format=${format}` : ""}`
      ),
  });

  const compsQuery = useQuery({
    queryKey: ["competitions"],
    queryFn: () => apiFetch<{ competitions: Competition[] }>("/api/competitions"),
  });

  const playersQuery = useQuery({
    queryKey: ["players", "top-runs"],
    queryFn: () => apiFetch<{ players: PlayerLeader[] }>("/api/v1/players?format=T20&sortBy=runs"),
  });

  const leaderboardQuery = useQuery({
    queryKey: ["leaderboard", "global-preview"],
    queryFn: () => apiFetch<{ leaderboard: LeaderRow[] }>("/api/leaderboard/global"),
  });

  const datasetQuery = useQuery({
    queryKey: ["dataset", "status"],
    queryFn: () =>
      apiFetch<{
        totals: { competitions: number; matches: number; teams: number; players: number; deliveries: number };
      }>("/api/v1/dataset/status"),
  });

  const personalizedQuery = useQuery({
    queryKey: ["personalized", "feed", Boolean(accessToken)],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<{ personalized: boolean; recommendedMatches: MatchCardData[] }>(
        "/api/v1/personalized/feed",
        { token: accessToken }
      ),
  });

  const liveMatches = liveQuery.data?.matches ?? [];
  const featuredLive = liveMatches[0] ?? null;

  const featuredAnalyticsQuery = useQuery({
    queryKey: ["featured-analytics", featuredLive?.id],
    enabled: Boolean(featuredLive?.id),
    queryFn: () =>
      apiFetch<{
        winProbability: { teamAPct: number; teamBPct: number; projectedScore: number | null };
      }>(`/api/matches/${featuredLive!.id}/analytics`),
    refetchInterval: 10_000,
  });

  const aiPulseQuery = useQuery({
    queryKey: ["featured-ai-pulse", featuredLive?.id],
    enabled: Boolean(featuredLive?.id),
    queryFn: () =>
      apiFetch<{ summary: string; provider: string }>(
        `/api/matches/${featuredLive!.id}/ai-summary`
      ),
    refetchInterval: 30_000,
  });

  const upcomingMatches = upcomingQuery.data?.matches ?? [];
  const completedMatches = completedQuery.data?.matches ?? [];
  const competitions = compsQuery.data?.competitions ?? [];
  const topPlayers = (playersQuery.data?.players ?? []).slice(0, 5);
  const topFans = (leaderboardQuery.data?.leaderboard ?? []).slice(0, 5);
  const totals = datasetQuery.data?.totals;

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />

      {/* Live Score Ticker */}
      {liveMatches.length > 0 && (
        <div className="border-b border-[var(--border)] bg-[var(--bg-secondary)]">
          <div className="mx-auto flex max-w-7xl items-center gap-4 overflow-x-auto px-4 py-2 text-xs sm:px-6">
            <span className="inline-flex shrink-0 items-center gap-1.5 font-bold uppercase tracking-wider text-rose-400">
              <Radio className="h-3.5 w-3.5 animate-pulse" /> Live Now
            </span>
            {liveMatches.map((m) => (
              <Link
                key={m.id}
                href={`/matches/${m.id}`}
                className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1 hover:border-[var(--accent)]"
              >
                <span className="font-bold">{m.teamA.shortName} vs {m.teamB.shortName}</span>
                {m.innings?.[0] && (
                  <span className="tabular-nums text-[var(--accent-emerald)] font-bold">
                    {m.innings[m.innings.length - 1].totalRuns}/{m.innings[m.innings.length - 1].totalWickets} ({m.innings[m.innings.length - 1].totalOvers})
                  </span>
                )}
              </Link>
            ))}
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 space-y-10">
        {/* Hero Broadcast Section */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22 }}
          className="grid gap-6 lg:grid-cols-12"
        >
          <Card className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between relative overflow-hidden">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-emerald-500/15 blur-3xl"
            />
            <div className="relative">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="success">Every Ball. Every Fan. Every Moment.</Badge>
                {totals && (
                  <Badge variant="info">
                    {totals.matches.toLocaleString()} Matches • {totals.deliveries.toLocaleString()} Balls
                  </Badge>
                )}
              </div>
              <h1 className="mt-4 text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.1] text-[var(--text)]">
                Real-Time Cricket <span className="text-[var(--accent)]">Intelligence</span> &amp; Fan Arena
              </h1>
              <p className="mt-3 max-w-xl text-sm sm:text-base text-[var(--text-muted)]">
                Follow live ball-by-ball telemetry over WebSockets, explore verified Cricsheet career
                records, lock over predictions, and ask database-grounded AI about every delivery.
              </p>
            </div>
            <div className="relative mt-6 flex flex-wrap gap-2.5 sm:gap-3">
              <Link href="/matches/live" className="w-full sm:w-auto">
                <Button size="lg" className="w-full sm:w-auto">
                  <Radio className="h-4 w-4" /> Open Live Match Centre
                </Button>
              </Link>
              <Link href="/arena" className="flex-1 sm:flex-initial">
                <Button variant="secondary" size="lg" className="w-full">
                  <Target className="h-4 w-4" /> Predictions
                </Button>
              </Link>
              <Link href="/ai" className="flex-1 sm:flex-initial">
                <Button variant="outline" size="lg" className="w-full">
                  <Sparkles className="h-4 w-4" /> AI Studio
                </Button>
              </Link>
            </div>
          </Card>

          {/* Featured Live Match Spotlight */}
          <Card elevated glow={Boolean(featuredLive)} className="lg:col-span-5 p-6 flex flex-col justify-between">
            {liveQuery.isLoading ? (
              <div className="space-y-4">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-9 w-40" />
              </div>
            ) : featuredLive ? (
              <>
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      Featured Live • {featuredLive.competition.shortName}
                    </span>
                    <LiveIndicator label="LIVE WS" />
                  </div>
                  <div className="mt-5 space-y-4">
                    {[featuredLive.teamA, featuredLive.teamB].map((team, idx) => {
                      const inn =
                        featuredLive.innings?.find((i) => i.battingTeamId === team.id) ??
                        featuredLive.innings?.[idx];
                      return (
                        <div key={team.shortName} className="flex items-center justify-between">
                          <div className="flex items-center gap-3 min-w-0">
                            <TeamCrest shortName={team.shortName} size="md" />
                            <div className="min-w-0">
                              <p className="font-bold text-[var(--text)] truncate">{team.name}</p>
                              <p className="text-xs text-[var(--text-muted)]">{team.shortName}</p>
                            </div>
                          </div>
                          <div className="text-right tabular-nums shrink-0">
                            {inn ? (
                              <>
                                <p className="text-2xl font-extrabold text-[var(--accent)]">
                                  {inn.totalRuns}/{inn.totalWickets}
                                </p>
                                <p className="text-xs text-[var(--text-muted)]">{inn.totalOvers} ov</p>
                              </>
                            ) : (
                              <span className="text-xs text-[var(--text-muted)]">Yet to bat</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  {featuredAnalyticsQuery.data?.winProbability && (
                    <div className="mt-4 pt-3 border-t border-[var(--border)] space-y-1.5">
                      <div className="flex justify-between text-[11px] font-bold">
                        <span className="text-[var(--accent-emerald)]">
                          {featuredLive.teamA.shortName} {featuredAnalyticsQuery.data.winProbability.teamAPct}%
                        </span>
                        <span className="text-[var(--text-muted)] uppercase">Win Prob</span>
                        <span className="text-[var(--info)]">
                          {featuredAnalyticsQuery.data.winProbability.teamBPct}% {featuredLive.teamB.shortName}
                        </span>
                      </div>
                      <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg)]">
                        <div
                          className="bg-emerald-500 transition-all duration-500"
                          style={{ width: `${featuredAnalyticsQuery.data.winProbability.teamAPct}%` }}
                        />
                        <div
                          className="bg-sky-500 transition-all duration-500"
                          style={{ width: `${featuredAnalyticsQuery.data.winProbability.teamBPct}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
                <div className="mt-5 flex items-center justify-between border-t border-[var(--border)] pt-4">
                  <span className="text-xs font-medium text-[var(--accent-emerald)]">
                    Streaming ball-by-ball
                  </span>
                  <Link href={`/matches/${featuredLive.id}`}>
                    <Button size="sm">
                      Watch Live <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
              </>
            ) : (
              <EmptyState
                title="No live matches"
                description="Start the demo simulator from the Admin dashboard or check upcoming fixtures."
              />
            )}
          </Card>
        </motion.section>

        {/* Dataset Telemetry Strip */}
        {totals && (
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <StatTile label="Competitions" value={totals.competitions} accent="emerald" />
            <StatTile label="Matches" value={totals.matches.toLocaleString()} accent="lime" />
            <StatTile label="Teams" value={totals.teams.toLocaleString()} />
            <StatTile label="Players" value={totals.players.toLocaleString()} accent="info" />
            <div className="col-span-2 sm:col-span-1">
              <StatTile label="Deliveries" value={totals.deliveries.toLocaleString()} accent="amber" />
            </div>
          </section>
        )}

        {/* Live AI Match Pulse */}
        {aiPulseQuery.data?.summary && (
          <Card className="p-4 sm:p-5 border-[var(--info)]/30 bg-gradient-to-r from-sky-500/10 via-transparent to-emerald-500/10 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 max-w-3xl">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[var(--info)]" />
                <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--info)]">
                  Live AI Match Pulse
                </span>
                <Badge variant="info">{aiPulseQuery.data.provider}</Badge>
              </div>
              <p className="text-sm text-[var(--text)]">{aiPulseQuery.data.summary}</p>
            </div>
            <Link href="/ai">
              <Button size="sm" variant="secondary">
                Open AI Studio <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </Card>
        )}

        {/* Personalized Feed (Logged-in fans) */}
        {user && personalizedQuery.data?.personalized && personalizedQuery.data.recommendedMatches.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold">For You</h2>
              <Link href="/onboarding" className="text-xs font-semibold text-[var(--accent)] hover:underline">
                Customize preferences
              </Link>
            </div>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {personalizedQuery.data.recommendedMatches.slice(0, 3).map((m) => (
                <MatchCard key={m.id} match={m} />
              ))}
            </div>
          </section>
        )}

        {/* Live Matches Grid */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Radio className="h-5 w-5 text-rose-400" />
              <h2 className="text-xl font-bold">Live Matches</h2>
            </div>
            <Link href="/matches/live" className="text-xs font-semibold text-[var(--accent)] hover:underline">
              Open Live Centre →
            </Link>
          </div>
          {liveQuery.isError ? (
            <ErrorState message="Could not load live matches." onRetry={() => liveQuery.refetch()} />
          ) : liveQuery.isLoading ? (
            <div className="grid gap-4 md:grid-cols-2">
              <Skeleton className="h-44" />
              <Skeleton className="h-44" />
            </div>
          ) : liveMatches.length === 0 ? (
            <EmptyState title="No live matches active" description="Check upcoming fixtures or historical matches below." />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {liveMatches.map((m) => (
                <MatchCard key={m.id} match={m} />
              ))}
            </div>
          )}
        </section>

        {/* Upcoming Fixtures */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-5 w-5 text-sky-400" />
              <h2 className="text-xl font-bold">Upcoming Fixtures</h2>
            </div>
            <Link href="/matches?status=UPCOMING" className="text-xs font-semibold text-[var(--accent)] hover:underline">
              View all →
            </Link>
          </div>
          {upcomingQuery.isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-40" />)}
            </div>
          ) : upcomingMatches.length === 0 ? (
            <EmptyState title="No upcoming fixtures" description="New fixtures will appear once scheduled." />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {upcomingMatches.map((m) => (
                <MatchCard key={m.id} match={m} />
              ))}
            </div>
          )}
        </section>

        {/* Recently Completed Matches */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold">Recent Verified Results</h2>
            <div className="flex items-center gap-1.5">
              {["", "T20", "ODI", "TEST"].map((f) => (
                <Button
                  key={f || "ALL"}
                  size="sm"
                  variant={format === f ? "primary" : "outline"}
                  onClick={() => setFormat(f)}
                >
                  {f || "All"}
                </Button>
              ))}
            </div>
          </div>
          {completedQuery.isLoading ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((i) => <Skeleton key={i} className="h-44" />)}
            </div>
          ) : completedMatches.length === 0 ? (
            <EmptyState title="No completed matches for this filter" description="Try switching formats." />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {completedMatches.map((m) => (
                <MatchCard key={m.id} match={m} />
              ))}
            </div>
          )}
        </section>

        {/* Bottom Intelligence Row: Trending Players + Leaderboard Preview + Competitions */}
        <section className="grid gap-6 lg:grid-cols-3">
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[var(--accent-emerald)]" />
                <h3 className="font-bold">Top T20 Run Scorers</h3>
              </div>
              <Link href="/players" className="text-xs font-semibold text-[var(--accent)]">All →</Link>
            </div>
            <div className="space-y-2.5">
              {topPlayers.map((p, idx) => (
                <Link
                  key={p.id}
                  href={`/players/${p.id}`}
                  className="flex items-center justify-between rounded-xl border border-[var(--border)] px-3 py-2 text-sm hover:border-[var(--accent)]"
                >
                  <span className="font-medium truncate">
                    <span className="text-xs text-[var(--text-muted)] mr-2">{idx + 1}.</span>
                    {p.name}
                  </span>
                  <span className="font-extrabold tabular-nums text-[var(--accent-emerald)]">
                    {p.stat?.runs ?? 0} <span className="text-[11px] font-normal text-[var(--text-muted)]">runs</span>
                  </span>
                </Link>
              ))}
            </div>
          </Card>

          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-[var(--warning)]" />
                <h3 className="font-bold">Fan Leaderboard</h3>
              </div>
              <Link href="/leaderboard" className="text-xs font-semibold text-[var(--accent)]">Full →</Link>
            </div>
            <div className="space-y-2.5">
              {topFans.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No ranked predictions yet.</p>
              ) : (
                topFans.map((f) => (
                  <div
                    key={f.userId}
                    className="flex items-center justify-between rounded-xl border border-[var(--border)] px-3 py-2 text-sm"
                  >
                    <span className="font-medium truncate">
                      <span className="font-bold text-[var(--warning)] mr-2">#{f.rank}</span>
                      {f.displayName}
                    </span>
                    <span className="font-extrabold tabular-nums text-[var(--accent)]">{f.points} pts</span>
                  </div>
                ))
              )}
            </div>
          </Card>

          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[var(--info)]" />
                <h3 className="font-bold">Featured Competitions</h3>
              </div>
              <Link href="/competitions" className="text-xs font-semibold text-[var(--accent)]">All →</Link>
            </div>
            <div className="flex flex-wrap gap-2">
              {competitions.slice(0, 9).map((c) => (
                <Link
                  key={c.id}
                  href={`/competitions/${c.key}`}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-xs font-semibold hover:border-[var(--accent)]"
                >
                  {c.shortName} ({c._count.matches})
                </Link>
              ))}
            </div>
          </Card>
        </section>
      </main>
      <Footer />
    </div>
  );
}
