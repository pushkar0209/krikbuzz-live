"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Radio,
  MessageSquare,
  Sparkles,
  Target,
  BarChart3,
  ClipboardList,
  Send,
  WifiOff,
  RefreshCw,
  Lock,
  Flag,
  Share2,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "./Providers";
import { useMatchSocket } from "@/hooks/useMatchSocket";
import { useToast } from "./ui/Toast";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LiveIndicator,
  Skeleton,
  TeamCrest,
} from "./ui/Primitives";
import { OverRunChart } from "./match/OverRunChart";
import { WormChart, type WormPoint } from "./match/WormChart";

export type MatchTab = "overview" | "scorecard" | "commentary" | "statistics" | "predictions" | "chat";

interface MatchDetail {
  id: string;
  format: string;
  status: string;
  startDate: string;
  oversLimit: number | null;
  outcomeText: string | null;
  isDemo: boolean;
  competition: { id: string; key: string; name: string; shortName: string };
  venue: { name: string; city: string | null } | null;
  teamA: { id: string; name: string; shortName: string };
  teamB: { id: string; name: string; shortName: string };
  innings: Array<{
    id: string;
    inningsNumber: number;
    battingTeam: { id: string; name: string; shortName: string };
    totalRuns: number;
    totalWickets: number;
    totalOvers: number;
    targetRuns: number | null;
    extrasTotal: number;
    wides: number;
    noballs: number;
    byes: number;
    legbyes: number;
    battingCards: Array<{
      id: string;
      player: { id: string; name: string };
      runs: number;
      balls: number;
      fours: number;
      sixes: number;
      strikeRate: number;
      isNotOut: boolean;
      dismissalText: string | null;
    }>;
    bowlingCards: Array<{
      id: string;
      player: { id: string; name: string };
      overs: number;
      maidens: number;
      runsConceded: number;
      wickets: number;
      economy: number;
      wides?: number;
      noballs?: number;
    }>;
    wickets: Array<{
      id: string;
      wicketNo: number;
      teamScore: number;
      overDecimal: number;
      playerOut: { name: string };
      kind: string;
    }>;
    deliveries?: Array<{
      overNumber: number;
      totalRuns: number;
      isWicket: boolean;
    }>;
  }>;
}

interface PredictionRow {
  id: string;
  innings: number;
  over: number;
  bucket: string;
  pointsAwarded: number | null;
  isExact: boolean;
  isAdjacent: boolean;
}

interface MatchAnalytics {
  winProbability: {
    teamAPct: number;
    teamBPct: number;
    projectedScore: number | null;
    parScore: number | null;
  };
  worm: WormPoint[];
  boundarySummary: Array<{
    inningsNumber: number;
    fours: number;
    sixes: number;
    dots: number;
    totalDeliveries: number;
  }>;
  headToHead: {
    totalPlayed: number;
    teamA: { shortName: string; wins: number };
    teamB: { shortName: string; wins: number };
    noResultOrTie: number;
  };
}

interface WinnerPoll {
  totalVotes: number;
  teamA: { id: string; shortName: string; votes: number; pct: number };
  teamB: { id: string; shortName: string; votes: number; pct: number };
  myVoteTeamId: string | null;
}

const SUGGESTED_QUESTIONS = [
  "Who is the top scorer?",
  "Who is the best bowler?",
  "What is the current run rate?",
  "What is the match summary?",
];

function calcOversFloatToDecimal(overs: number): number {
  const whole = Math.floor(overs);
  const balls = Math.round((overs - whole) * 10);
  return whole + balls / 6;
}

export function MatchCentreView({
  matchId,
  initialTab = "overview",
}: {
  matchId: string;
  initialTab?: MatchTab;
}) {
  const { accessToken, user } = useAuth();
  const { toast } = useToast();
  const [match, setMatch] = useState<MatchDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isCachedOffline, setIsCachedOffline] = useState(false);
  const [tab, setTab] = useState<MatchTab>(initialTab);
  const [selectedInningsIdx, setSelectedInningsIdx] = useState(0);

  // Predictions state
  const [predInnings, setPredInnings] = useState(1);
  const [predOver, setPredOver] = useState(1);
  const [predBucket, setPredBucket] = useState<"0-5" | "6-10" | "11+">("6-10");
  const [myPredictions, setMyPredictions] = useState<PredictionRow[]>([]);
  const [predSubmitting, setPredSubmitting] = useState(false);

  // Chat state
  const [chatInput, setChatInput] = useState("");
  const [chatError, setChatError] = useState<string | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);

  // Ask AI state
  const [askInput, setAskInput] = useState("");
  const [askAnswer, setAskAnswer] = useState<{ answer: string; provider: string } | null>(null);
  const [askLoading, setAskLoading] = useState(false);

  // Advanced Cricket Analytics, Poll & Commentary Filter
  const [analytics, setAnalytics] = useState<MatchAnalytics | null>(null);
  const [winnerPoll, setWinnerPoll] = useState<WinnerPoll | null>(null);
  const [aiPulse, setAiPulse] = useState<{ summary: string; provider: string; model: string } | null>(null);
  const [commFilter, setCommFilter] = useState<"ALL" | "WICKETS" | "BOUNDARIES" | "SIXES" | "EXTRAS">("ALL");

  const isLive = match?.status === "LIVE" || matchId === "demo" || matchId === "demo-2";
  const { connected, balls, commentaries, chatMessages, setChatMessages } = useMatchSocket(
    matchId,
    isLive
  );

  const loadMatch = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiFetch<{ match: MatchDetail }>(`/api/v1/matches/${matchId}`);
      setMatch(res.match);
      setIsCachedOffline(false);
      localStorage.setItem(`kb_cached_match_${matchId}`, JSON.stringify(res.match));
      if (res.match.innings.length > 0) {
        const latestInn = res.match.innings[res.match.innings.length - 1];
        setPredInnings(latestInn.inningsNumber);
        setPredOver(Math.min(res.match.oversLimit ?? 20, Math.floor(latestInn.totalOvers) + 2));
      }
    } catch (err) {
      const cached = localStorage.getItem(`kb_cached_match_${matchId}`);
      if (cached) {
        setMatch(JSON.parse(cached));
        setIsCachedOffline(true);
      } else {
        setLoadError(err instanceof Error ? err.message : "Failed to load match");
      }
    } finally {
      setLoading(false);
    }
  };

  const loadPredictions = () => {
    apiFetch<{ myPredictions: PredictionRow[] }>(`/api/matches/${matchId}/predictions`, {
      token: accessToken,
    })
      .then((res) => setMyPredictions(res.myPredictions ?? []))
      .catch(() => {});
  };

  const loadAnalyticsAndPoll = () => {
    apiFetch<MatchAnalytics>(`/api/matches/${matchId}/analytics`)
      .then(setAnalytics)
      .catch(() => {});
    apiFetch<WinnerPoll>(`/api/matches/${matchId}/winner-prediction`, { token: accessToken })
      .then(setWinnerPoll)
      .catch(() => {});
    apiFetch<{ summary: string; provider: string; model: string }>(`/api/matches/${matchId}/ai-summary`)
      .then(setAiPulse)
      .catch(() => {});
  };

  useEffect(() => {
    loadMatch();
    loadPredictions();
    loadAnalyticsAndPoll();
    apiFetch<{ messages: typeof chatMessages }>(`/api/matches/${matchId}/chat`)
      .then((res) => setChatMessages(res.messages))
      .catch(() => {});
  }, [matchId, accessToken]);

  useEffect(() => {
    if (balls.length > 0) {
      apiFetch<{ match: MatchDetail }>(`/api/v1/matches/${matchId}`)
        .then((res) => {
          setMatch(res.match);
          localStorage.setItem(`kb_cached_match_${matchId}`, JSON.stringify(res.match));
        })
        .catch(() => {});
      apiFetch<MatchAnalytics>(`/api/matches/${matchId}/analytics`)
        .then(setAnalytics)
        .catch(() => {});
    }
  }, [balls.length, matchId]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatMessages.length]);

  const submitPrediction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) {
      toast({ type: "error", title: "Sign in required", message: "Log in to lock over predictions." });
      return;
    }
    setPredSubmitting(true);
    try {
      await apiFetch(`/api/matches/${matchId}/predictions`, {
        method: "POST",
        token: accessToken,
        body: JSON.stringify({ innings: predInnings, over: predOver, bucket: predBucket }),
      });
      toast({
        type: "success",
        title: "Prediction Locked",
        message: `Innings ${predInnings}, Over ${predOver + 1}: ${predBucket} runs.`,
      });
      loadPredictions();
    } catch (err) {
      toast({
        type: "error",
        title: "Prediction Rejected",
        message: err instanceof ApiError ? err.message : "Unable to lock prediction",
      });
    } finally {
      setPredSubmitting(false);
    }
  };

  const sendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    setChatError(null);
    if (!accessToken) {
      setChatError("Please log in to join fan chat.");
      return;
    }
    if (!chatInput.trim()) return;
    try {
      await apiFetch(`/api/matches/${matchId}/chat`, {
        method: "POST",
        token: accessToken,
        body: JSON.stringify({ content: chatInput.trim() }),
      });
      setChatInput("");
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Failed to send message";
      setChatError(msg);
      toast({ type: "error", title: "Message not sent", message: msg });
    }
  };

  const reportChat = async (msgId: string) => {
    if (!accessToken) {
      toast({ type: "info", title: "Log in required", message: "Sign in to report messages." });
      return;
    }
    await apiFetch(`/api/matches/${matchId}/chat/${msgId}/report`, {
      method: "POST",
      token: accessToken,
      body: JSON.stringify({ reason: "Flagged by fan in match chat" }),
    }).catch(() => {});
    toast({ type: "success", title: "Report submitted", message: "Moderators will review this message." });
  };

  const reactChat = async (msgId: string, emoji: "🔥" | "👏" | "🏏" | "🤯") => {
    if (!accessToken) {
      toast({ type: "info", title: "Log in required", message: "Sign in to react to messages." });
      return;
    }
    try {
      const res = await apiFetch<{ reactions: Record<string, number> }>(
        `/api/matches/${matchId}/chat/${msgId}/react`,
        { method: "POST", token: accessToken, body: JSON.stringify({ emoji }) }
      );
      setChatMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, reactions: res.reactions } : m))
      );
    } catch {
      // ignore
    }
  };

  const voteWinner = async (teamId: string) => {
    if (!accessToken) {
      toast({ type: "info", title: "Log in required", message: "Sign in to vote in the match poll." });
      return;
    }
    await apiFetch(`/api/matches/${matchId}/winner-prediction`, {
      method: "POST",
      token: accessToken,
      body: JSON.stringify({ teamId }),
    });
    toast({ type: "success", title: "Vote recorded" });
    loadAnalyticsAndPoll();
  };

  const askMatch = async (qOverride?: string) => {
    const q = (qOverride ?? askInput).trim();
    if (!q) return;
    if (qOverride) setAskInput(q);
    setAskLoading(true);
    try {
      const res = await apiFetch<{ answer: string; provider: string }>(`/api/matches/${matchId}/ask`, {
        method: "POST",
        token: accessToken,
        body: JSON.stringify({ question: q }),
      });
      setAskAnswer(res);
    } catch {
      setAskAnswer({ answer: "Unable to query match intelligence right now.", provider: "error" });
    } finally {
      setAskLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
        <Skeleton className="h-48 w-full" />
        <div className="grid gap-6 lg:grid-cols-3">
          <Skeleton className="h-80 lg:col-span-2" />
          <Skeleton className="h-80" />
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <ErrorState message={loadError} onRetry={loadMatch} />
      </div>
    );
  }

  if (!match) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <EmptyState
          title="Match not found"
          description="This match ID does not exist or has been removed."
          action={
            <Link href="/matches">
              <Button variant="secondary" size="sm">Browse Matches</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const tabs: Array<{ id: MatchTab; label: string; href: string; icon: React.ReactNode }> = [
    { id: "overview", label: "Overview", href: `/matches/${matchId}`, icon: <Radio className="w-4 h-4" /> },
    { id: "scorecard", label: "Scorecard", href: `/matches/${matchId}/scorecard`, icon: <ClipboardList className="w-4 h-4" /> },
    { id: "commentary", label: "Commentary", href: `/matches/${matchId}/commentary`, icon: <MessageSquare className="w-4 h-4" /> },
    { id: "statistics", label: "Statistics", href: `/matches/${matchId}/statistics`, icon: <BarChart3 className="w-4 h-4" /> },
    { id: "predictions", label: "Predictions", href: `/matches/${matchId}/predictions`, icon: <Target className="w-4 h-4" /> },
    { id: "chat", label: "Fan Chat", href: `/matches/${matchId}/chat`, icon: <MessageSquare className="w-4 h-4" /> },
  ];

  const recentBalls = [...balls].reverse().slice(0, 18);
  const filteredBalls = recentBalls.filter((b) => {
    if (commFilter === "WICKETS") return b.isWicket;
    if (commFilter === "BOUNDARIES") return b.isFour || b.isSix;
    if (commFilter === "SIXES") return b.isSix;
    if (commFilter === "EXTRAS") return b.extrasRuns > 0;
    return true;
  });
  const activeInnings = match.innings[selectedInningsIdx] ?? match.innings[0];
  const latestInnings = match.innings[match.innings.length - 1];
  const crr =
    latestInnings && latestInnings.totalOvers > 0
      ? (latestInnings.totalRuns / calcOversFloatToDecimal(latestInnings.totalOvers)).toFixed(2)
      : "0.00";

  const overChartData = (() => {
    const deliveries =
      activeInnings?.deliveries && activeInnings.deliveries.length > 0
        ? activeInnings.deliveries
        : balls.filter((b) => b.inningsNumber === activeInnings?.inningsNumber);
    const byOver = new Map<number, { runs: number; wickets: number }>();
    for (const d of deliveries) {
      const cur = byOver.get(d.overNumber) ?? { runs: 0, wickets: 0 };
      cur.runs += d.totalRuns;
      if (d.isWicket) cur.wickets += 1;
      byOver.set(d.overNumber, cur);
    }
    return Array.from(byOver.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([ov, v]) => ({ over: `Ov ${ov + 1}`, runs: v.runs, wickets: v.wickets }));
  })();

  const isPredictionLocked = (inn: number, ov: number) => {
    if (!latestInnings) return false;
    if (inn < latestInnings.inningsNumber) return true;
    if (inn === latestInnings.inningsNumber && ov <= Math.floor(latestInnings.totalOvers)) return true;
    return false;
  };

  const lastBall = recentBalls[0] ?? null;
  const currentOverNum = latestInnings ? Math.floor(latestInnings.totalOvers) : 0;
  const thisOverBalls = balls.filter(
    (b) =>
      latestInnings &&
      b.inningsNumber === latestInnings.inningsNumber &&
      b.overNumber === currentOverNum
  );
  const notOutBatters = (latestInnings?.battingCards ?? []).filter((b) => b.isNotOut).slice(0, 2);
  const currentBowlerCard = lastBall
    ? (latestInnings?.bowlingCards ?? []).find((bw) => bw.player.name === lastBall.bowler) ??
      latestInnings?.bowlingCards?.[latestInnings.bowlingCards.length - 1]
    : latestInnings?.bowlingCards?.[latestInnings.bowlingCards.length - 1];

  const shareMatch = async () => {
    const url = typeof window !== "undefined" ? window.location.href : "";
    const title = `${match.teamA.shortName} vs ${match.teamB.shortName} — Krikbuzz Live`;
    if (typeof navigator !== "undefined" && navigator.share) {
      await navigator.share({ title, url }).catch(() => {});
    } else if (typeof navigator !== "undefined" && navigator.clipboard) {
      await navigator.clipboard.writeText(url).catch(() => {});
      toast({ type: "success", title: "Match link copied", message: "Ready to share with friends." });
    }
  };

  const lastBallLabel = lastBall
    ? lastBall.isWicket
      ? "WICKET!"
      : lastBall.isSix
      ? "SIX!"
      : lastBall.isFour
      ? "FOUR!"
      : lastBall.wides > 0
      ? `${lastBall.totalRuns} WD`
      : lastBall.noballs > 0
      ? `${lastBall.totalRuns} NB`
      : lastBall.totalRuns === 0
      ? "DOT"
      : `${lastBall.totalRuns} RUN${lastBall.totalRuns > 1 ? "S" : ""}`
    : null;

  return (
    <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 space-y-5">
      {/* Mobile Sticky Live Score Strip */}
      {isLive && latestInnings && (
        <div className="sticky top-16 z-30 -mx-4 px-4 py-2 border-b border-[var(--border)] bg-[var(--bg-secondary)]/95 backdrop-blur-md flex items-center justify-between text-xs md:hidden">
          <div className="flex items-center gap-2 min-w-0">
            <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse shrink-0" />
            <span className="font-bold truncate">
              {latestInnings.battingTeam.shortName} {latestInnings.totalRuns}/{latestInnings.totalWickets}
            </span>
            <span className="text-[var(--text-muted)] tabular-nums">({latestInnings.totalOvers})</span>
          </div>
          {lastBallLabel && (
            <Badge
              variant={
                lastBall?.isWicket
                  ? "danger"
                  : lastBall?.isSix
                  ? "info"
                  : lastBall?.isFour
                  ? "success"
                  : "default"
              }
            >
              {lastBallLabel}
            </Badge>
          )}
        </div>
      )}

      {/* Broadcast Scoreboard Header */}
      <Card glow={isLive} className="p-5 sm:p-6 relative overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge variant="success">{match.competition.shortName}</Badge>
            <Badge variant="default">{match.format}</Badge>
            {match.venue && (
              <span className="text-[var(--text-muted)]">
                {match.venue.name}{match.venue.city ? `, ${match.venue.city}` : ""}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {lastBallLabel && (
              <motion.span
                key={lastBall?.seq}
                initial={{ scale: 0.85, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className={`hidden sm:inline-flex items-center rounded-xl px-3 py-1 text-xs font-extrabold tracking-wide ${
                  lastBall?.isWicket
                    ? "bg-rose-500 text-white"
                    : lastBall?.isSix
                    ? "bg-sky-500 text-white"
                    : lastBall?.isFour
                    ? "bg-emerald-500 text-white"
                    : "bg-[var(--surface-elevated)] text-[var(--text)]"
                }`}
              >
                {lastBallLabel}
              </motion.span>
            )}
            {isCachedOffline && (
              <Badge variant="warning">
                <WifiOff className="h-3 w-3" /> Offline Cached Scorecard
              </Badge>
            )}
            {isLive && (
              <LiveIndicator
                label={connected ? "LIVE WS" : "RECONNECTING"}
                active={connected}
              />
            )}
            <Button
              variant="outline"
              size="icon"
              onClick={shareMatch}
              aria-label="Share match"
            >
              <Share2 className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={loadMatch}
              aria-label="Refresh match"
            >
              <RefreshCw className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <h1 className="mt-3 text-xl sm:text-3xl font-extrabold tracking-tight">
          {match.teamA.name} <span className="text-[var(--text-muted)] font-normal">vs</span> {match.teamB.name}
        </h1>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {match.innings.map((inn) => (
            <motion.div
              key={`${inn.id}-${inn.totalRuns}-${inn.totalWickets}`}
              initial={{ opacity: 0.85 }}
              animate={{ opacity: 1 }}
              className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4 flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <TeamCrest shortName={inn.battingTeam.shortName} size="md" />
                <div>
                  <p className="font-bold text-sm sm:text-base">{inn.battingTeam.name}</p>
                  <p className="text-xs text-[var(--text-muted)]">
                    Innings {inn.inningsNumber}
                    {inn.targetRuns ? ` • Target ${inn.targetRuns}` : ""}
                  </p>
                </div>
              </div>
              <div className="text-right tabular-nums">
                <p className="text-2xl sm:text-3xl font-extrabold text-[var(--accent)]">
                  {inn.totalRuns}/{inn.totalWickets}
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  {inn.totalOvers} ov
                </p>
              </div>
            </motion.div>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <span className="text-[var(--text-muted)]">
              CRR: <strong className="text-[var(--text)] tabular-nums">{crr}</strong>
            </span>
            {analytics?.winProbability.projectedScore && (
              <span className="text-[var(--text-muted)]">
                Projected: <strong className="text-[var(--accent)] tabular-nums">{analytics.winProbability.projectedScore}</strong>
              </span>
            )}
            {match.outcomeText && (
              <span className="font-semibold text-[var(--accent-emerald)]">{match.outcomeText}</span>
            )}
          </div>
          {recentBalls.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5" aria-label="Recent deliveries">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] mr-1">
                Recent:
              </span>
              {recentBalls.slice(0, 10).map((b) => (
                <span
                  key={b.seq}
                  className={`inline-flex h-7 min-w-7 items-center justify-center rounded-lg px-1.5 text-xs font-extrabold tabular-nums ${
                    b.isWicket
                      ? "bg-rose-500 text-white"
                      : b.isSix
                      ? "bg-sky-500 text-white"
                      : b.isFour
                      ? "bg-emerald-500 text-white"
                      : "bg-[var(--surface-elevated)] text-[var(--text)]"
                  }`}
                >
                  {b.isWicket
                    ? "W"
                    : b.wides > 0
                    ? `${b.totalRuns}wd`
                    : b.noballs > 0
                    ? `${b.totalRuns}nb`
                    : b.totalRuns}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* On-Crease Batters, Current Bowler & This Over Strip (Cricbuzz/CREX style) */}
        {isLive && (notOutBatters.length > 0 || currentBowlerCard) && (
          <div className="mt-4 pt-3 border-t border-[var(--border)] grid gap-3 sm:grid-cols-2 text-xs">
            <div className="space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                At the Crease
              </p>
              <div className="flex flex-wrap gap-3">
                {notOutBatters.map((bat) => {
                  const isStriker = lastBall?.batter === bat.player.name;
                  return (
                    <Link
                      key={bat.id}
                      href={`/players/${bat.player.id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 hover:border-[var(--accent)]"
                    >
                      <span className="font-bold text-[var(--text)]">
                        {bat.player.name}{isStriker ? "*" : ""}
                      </span>
                      <span className="tabular-nums font-extrabold text-[var(--accent)]">
                        {bat.runs}
                      </span>
                      <span className="tabular-nums text-[var(--text-muted)]">({bat.balls})</span>
                    </Link>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5 sm:text-right">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Bowling • This Over ({currentOverNum + 1})
              </p>
              <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                {currentBowlerCard && (
                  <Link
                    href={`/players/${currentBowlerCard.player.id}`}
                    className="font-semibold text-[var(--text)] hover:text-[var(--accent)]"
                  >
                    {currentBowlerCard.player.name}{" "}
                    <span className="tabular-nums text-[var(--accent-emerald)]">
                      {currentBowlerCard.wickets}/{currentBowlerCard.runsConceded}
                    </span>{" "}
                    <span className="tabular-nums text-[var(--text-muted)]">
                      ({currentBowlerCard.overs})
                    </span>
                  </Link>
                )}
                {thisOverBalls.length > 0 && (
                  <div className="flex items-center gap-1">
                    {thisOverBalls.map((b) => (
                      <span
                        key={b.seq}
                        className={`inline-flex h-5 min-w-5 items-center justify-center rounded px-1 text-[10px] font-extrabold tabular-nums ${
                          b.isWicket
                            ? "bg-rose-500 text-white"
                            : b.isSix
                            ? "bg-sky-500 text-white"
                            : b.isFour
                            ? "bg-emerald-500 text-white"
                            : "bg-[var(--surface-elevated)] text-[var(--text)]"
                        }`}
                      >
                        {b.isWicket ? "W" : b.wides > 0 ? `${b.totalRuns}wd` : b.noballs > 0 ? `${b.totalRuns}nb` : b.totalRuns}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Live Win Probability Bar (CREX / ESPNcricinfo style) */}
        {analytics && (
          <div className="mt-4 pt-3 border-t border-[var(--border)] space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span className="text-[var(--accent-emerald)]">
                {match.teamA.shortName} {analytics.winProbability.teamAPct}%
              </span>
              <span className="uppercase tracking-wider text-[var(--text-muted)]">Win Probability</span>
              <span className="text-[var(--info)]">
                {analytics.winProbability.teamBPct}% {match.teamB.shortName}
              </span>
            </div>
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--surface-elevated)]">
              <div
                className="bg-emerald-500 transition-all duration-500"
                style={{ width: `${analytics.winProbability.teamAPct}%` }}
              />
              <div
                className="bg-sky-500 transition-all duration-500"
                style={{ width: `${analytics.winProbability.teamBPct}%` }}
              />
            </div>
          </div>
        )}
      </Card>

      {/* Match Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto border-b border-[var(--border)] pb-3">
        {tabs.map((t) => (
          <Link
            key={t.id}
            href={t.href}
            onClick={(e) => {
              e.preventDefault();
              setTab(t.id);
              window.history.replaceState(null, "", t.href);
            }}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold transition ${
              tab === t.id
                ? "bg-[var(--accent)] text-[var(--accent-foreground)]"
                : "text-[var(--text-muted)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text)]"
            }`}
          >
            {t.icon}
            {t.label}
          </Link>
        ))}
      </div>

      {/* Main Content + Ask the Match Sidebar */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          {tab === "overview" && aiPulse && (
            <Card className="p-4 border-[var(--info)]/30 bg-gradient-to-r from-sky-500/10 via-transparent to-emerald-500/10">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-[var(--info)]" />
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--info)]">
                      AI Match Pulse
                    </span>
                    <Badge variant="info">{aiPulse.provider}</Badge>
                  </div>
                  <p className="text-sm text-[var(--text)]">{aiPulse.summary}</p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={loadAnalyticsAndPoll}
                  aria-label="Refresh AI pulse"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </Button>
              </div>
            </Card>
          )}
          {(tab === "overview" || tab === "scorecard") && (
            <div className="space-y-4">
              {match.innings.length > 1 && (
                <div className="flex gap-2">
                  {match.innings.map((inn, idx) => (
                    <Button
                      key={inn.id}
                      size="sm"
                      variant={selectedInningsIdx === idx ? "primary" : "outline"}
                      onClick={() => setSelectedInningsIdx(idx)}
                    >
                      {inn.battingTeam.shortName} Innings {inn.inningsNumber}
                    </Button>
                  ))}
                </div>
              )}

              {activeInnings ? (
                <Card className="p-5 space-y-5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold">
                      {activeInnings.battingTeam.name} Scorecard
                    </h2>
                    <span className="text-sm font-extrabold tabular-nums text-[var(--accent)]">
                      {activeInnings.totalRuns}/{activeInnings.totalWickets} ({activeInnings.totalOvers} ov)
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-[var(--border)] text-left text-xs text-[var(--text-muted)]">
                          <th className="py-2">Batter</th>
                          <th className="py-2 text-right">R</th>
                          <th className="py-2 text-right">B</th>
                          <th className="py-2 text-right">4s</th>
                          <th className="py-2 text-right">6s</th>
                          <th className="py-2 text-right">SR</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeInnings.battingCards.map((b) => (
                          <tr key={b.id} className="border-b border-[var(--border)]/50">
                            <td className="py-2.5 pr-3">
                              <Link href={`/players/${b.player.id}`} className="font-semibold hover:text-[var(--accent)]">
                                {b.player.name} {b.isNotOut ? "*" : ""}
                              </Link>
                              {b.dismissalText && (
                                <p className="text-xs text-[var(--text-muted)]">{b.dismissalText}</p>
                              )}
                            </td>
                            <td className="py-2.5 text-right font-extrabold tabular-nums">{b.runs}</td>
                            <td className="py-2.5 text-right tabular-nums text-[var(--text-muted)]">{b.balls}</td>
                            <td className="py-2.5 text-right tabular-nums text-[var(--text-muted)]">{b.fours}</td>
                            <td className="py-2.5 text-right tabular-nums text-[var(--text-muted)]">{b.sixes}</td>
                            <td className="py-2.5 text-right tabular-nums text-[var(--text-muted)]">{b.strikeRate.toFixed(1)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <p className="text-xs text-[var(--text-muted)]">
                    Extras: <strong className="text-[var(--text)]">{activeInnings.extrasTotal}</strong> (wd {activeInnings.wides}, nb {activeInnings.noballs}, b {activeInnings.byes}, lb {activeInnings.legbyes})
                  </p>

                  <div className="overflow-x-auto pt-2 border-t border-[var(--border)]">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-[var(--border)] text-left text-xs text-[var(--text-muted)]">
                          <th className="py-2">Bowler</th>
                          <th className="py-2 text-right">O</th>
                          <th className="py-2 text-right">M</th>
                          <th className="py-2 text-right">R</th>
                          <th className="py-2 text-right">W</th>
                          <th className="py-2 text-right">Econ</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeInnings.bowlingCards.map((bw) => (
                          <tr key={bw.id} className="border-b border-[var(--border)]/50">
                            <td className="py-2.5 pr-3">
                              <Link href={`/players/${bw.player.id}`} className="font-semibold hover:text-[var(--accent)]">
                                {bw.player.name}
                              </Link>
                            </td>
                            <td className="py-2.5 text-right tabular-nums">{bw.overs}</td>
                            <td className="py-2.5 text-right tabular-nums text-[var(--text-muted)]">{bw.maidens}</td>
                            <td className="py-2.5 text-right tabular-nums text-[var(--text-muted)]">{bw.runsConceded}</td>
                            <td className="py-2.5 text-right font-extrabold tabular-nums text-[var(--accent-emerald)]">{bw.wickets}</td>
                            <td className="py-2.5 text-right tabular-nums text-[var(--text-muted)]">{bw.economy.toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              ) : (
                <EmptyState title="Scorecard unavailable" description="Innings have not started yet." />
              )}
            </div>
          )}

          {(tab === "overview" || tab === "commentary") && (
            <Card className="p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold">Ball-by-Ball Commentary</h2>
                <div className="flex flex-wrap gap-1">
                  {(["ALL", "WICKETS", "BOUNDARIES", "SIXES", "EXTRAS"] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setCommFilter(f)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                        commFilter === f
                          ? "bg-[var(--accent)] text-[var(--accent-foreground)]"
                          : "border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]"
                      }`}
                    >
                      {f === "ALL" ? "All" : f === "WICKETS" ? "Wickets" : f === "BOUNDARIES" ? "4s/6s" : f === "SIXES" ? "Sixes" : "Extras"}
                    </button>
                  ))}
                </div>
              </div>
              {filteredBalls.length === 0 ? (
                <EmptyState
                  title="No commentary frames match this filter"
                  description="Ball-by-ball updates stream automatically for live matches."
                />
              ) : (
                <div className="space-y-2.5" aria-live="polite">
                  {filteredBalls.map((b) => (
                    <div
                      key={b.seq}
                      className={`rounded-xl border p-3.5 text-sm ${
                        b.isWicket
                          ? "border-rose-500/40 bg-rose-500/10"
                          : b.isSix || b.isFour
                          ? "border-emerald-500/40 bg-emerald-500/10"
                          : "border-[var(--border)] bg-[var(--bg)]"
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-extrabold tabular-nums text-[var(--accent)]">
                          Inn {b.inningsNumber} • {b.overNumber}.{b.ballInOver}
                        </span>
                        <span className="text-[var(--text-muted)]">
                          {b.bowler} to {b.batter}
                        </span>
                      </div>
                      <p className="mt-1.5 text-[var(--text)]">
                        {commentaries[b.seq] ?? `${b.batter} scores ${b.totalRuns} run(s).`}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          {tab === "statistics" && (
            <Card className="p-5 space-y-6">
              <div>
                <h2 className="text-lg font-bold">Over-by-Over Run Progression</h2>
                <p className="text-xs text-[var(--text-muted)] mb-3">
                  {activeInnings?.battingTeam.name ?? "Innings"} run scoring rate per over
                </p>
                <OverRunChart data={overChartData} />
              </div>

              {analytics && (
                <div className="border-t border-[var(--border)] pt-5">
                  <h3 className="text-base font-bold">Worm Chart (Cumulative Runs)</h3>
                  <p className="text-xs text-[var(--text-muted)] mb-3">
                    Innings comparison over-by-over
                  </p>
                  <WormChart
                    data={analytics.worm}
                    teamAName={match.teamA.shortName}
                    teamBName={match.teamB.shortName}
                  />
                </div>
              )}

              {analytics && analytics.boundarySummary.length > 0 && (
                <div className="border-t border-[var(--border)] pt-4 grid gap-3 sm:grid-cols-2">
                  {analytics.boundarySummary.map((bs) => (
                    <div key={bs.inningsNumber} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5 text-xs space-y-1">
                      <p className="font-bold text-[var(--accent)]">Innings {bs.inningsNumber} Boundaries</p>
                      <p className="text-[var(--text-muted)]">
                        4s: <strong className="text-[var(--text)]">{bs.fours}</strong> • 6s:{" "}
                        <strong className="text-[var(--text)]">{bs.sixes}</strong> • Dots:{" "}
                        <strong className="text-[var(--text)]">{bs.dots}</strong> ({bs.totalDeliveries} balls)
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {analytics && (
                <div className="border-t border-[var(--border)] pt-4 space-y-2">
                  <h3 className="text-base font-bold">Head-to-Head ({match.teamA.shortName} vs {match.teamB.shortName})</h3>
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
                      <p className="text-lg font-extrabold text-[var(--accent-emerald)]">{analytics.headToHead.teamA.wins}</p>
                      <p className="text-[11px] text-[var(--text-muted)]">{match.teamA.shortName} Wins</p>
                    </div>
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
                      <p className="text-lg font-extrabold">{analytics.headToHead.totalPlayed}</p>
                      <p className="text-[11px] text-[var(--text-muted)]">Played</p>
                    </div>
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
                      <p className="text-lg font-extrabold text-[var(--info)]">{analytics.headToHead.teamB.wins}</p>
                      <p className="text-[11px] text-[var(--text-muted)]">{match.teamB.shortName} Wins</p>
                    </div>
                  </div>
                </div>
              )}

              <div className="border-t border-[var(--border)] pt-4 space-y-3">
                <h3 className="text-base font-bold">Fall of Wickets</h3>
                {match.innings.map((inn) => (
                  <div key={inn.id} className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-[var(--accent-emerald)]">
                      {inn.battingTeam.name}
                    </p>
                    {inn.wickets.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">No wickets recorded.</p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {inn.wickets.map((w) => (
                          <Badge key={w.id} variant="default">
                            {w.wicketNo}-{w.teamScore} ({w.playerOut.name}, {w.overDecimal} ov)
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          )}

          {tab === "predictions" && (
            <Card className="p-5 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold">Over Run-Bucket Predictions</h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    <strong>10 pts</strong> exact bucket • <strong>3 pts</strong> adjacent bucket • Locks at over start
                  </p>
                </div>
                {isPredictionLocked(predInnings, predOver) && (
                  <Badge variant="warning">
                    <Lock className="h-3 w-3" /> Over Locked
                  </Badge>
                )}
              </div>

              <form onSubmit={submitPrediction} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                      Innings
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={4}
                      value={predInnings}
                      onChange={(e) => setPredInnings(Number(e.target.value))}
                      className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-sm outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                      Over Number (0-indexed; Over 0 = 1st over)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={49}
                      value={predOver}
                      onChange={(e) => setPredOver(Number(e.target.value))}
                      className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-sm outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  {(["0-5", "6-10", "11+"] as const).map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setPredBucket(b)}
                      className={`rounded-xl border p-3 text-center transition cursor-pointer ${
                        predBucket === b
                          ? "border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]"
                          : "border-[var(--border)] bg-[var(--bg)] text-[var(--text)]"
                      }`}
                    >
                      <span className="block text-base font-extrabold">{b}</span>
                      <span className="text-[11px] text-[var(--text-muted)]">runs</span>
                    </button>
                  ))}
                </div>

                <Button type="submit" disabled={predSubmitting} className="w-full">
                  {predSubmitting ? "Locking..." : `Lock ${predBucket} Runs for Over ${predOver + 1}`}
                </Button>
              </form>

              {myPredictions.length > 0 && (
                <div className="border-t border-[var(--border)] pt-4 space-y-2">
                  <h3 className="text-sm font-bold">Your Predictions</h3>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {myPredictions.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs"
                      >
                        <span>
                          Inn {p.innings} • Ov {p.over + 1}: <strong>{p.bucket}</strong>
                        </span>
                        <Badge variant={p.pointsAwarded ? "success" : "default"}>
                          {p.pointsAwarded !== null ? `${p.pointsAwarded} pts` : "Pending"}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          )}

          {tab === "chat" && (
            <Card className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold">Realtime Fan Chat</h2>
                <span className="text-xs text-[var(--text-muted)]">5 msgs / 10s • AI Moderated</span>
              </div>

              <div
                ref={chatScrollRef}
                className="h-80 overflow-y-auto space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5"
              >
                {chatMessages.length === 0 ? (
                  <p className="text-sm text-[var(--text-muted)] text-center py-12">
                    No messages yet. Start the match conversation!
                  </p>
                ) : (
                  chatMessages.map((m) => (
                    <div key={m.id} className="flex items-start justify-between gap-2 text-sm group">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-elevated)] text-[11px] font-bold text-[var(--accent)]">
                          {m.user.displayName.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-xs text-[var(--accent-emerald)]">
                              {m.user.displayName}
                            </span>
                            <span className="text-[10px] text-[var(--text-muted)]">
                              {formatDistanceToNow(new Date(m.createdAt), { addSuffix: true })}
                            </span>
                          </div>
                          <p className="text-sm text-[var(--text)] break-words">{m.content}</p>
                          <div className="mt-1 flex items-center gap-1.5">
                            {(["🔥", "👏", "🏏", "🤯"] as const).map((em) => {
                              const count = (m.reactions as Record<string, number> | undefined)?.[em] ?? 0;
                              return (
                                <button
                                  key={em}
                                  type="button"
                                  onClick={() => reactChat(m.id, em)}
                                  className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 text-[10px] hover:border-[var(--accent)] cursor-pointer"
                                >
                                  {em} {count > 0 ? count : ""}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => reportChat(m.id)}
                        aria-label="Report message"
                        className="opacity-0 group-hover:opacity-100 text-[var(--text-muted)] hover:text-rose-400 p-1"
                      >
                        <Flag className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={sendChat} className="flex gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={user ? "Share your take on this over..." : "Log in to join fan chat..."}
                  className="h-10 flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 text-sm outline-none focus:border-[var(--accent)]"
                />
                <Button type="submit">
                  <Send className="h-4 w-4" /> Send
                </Button>
              </form>
              {chatError && <p className="text-xs text-rose-400">{chatError}</p>}
            </Card>
          )}
        </div>

        {/* Ask the Match AI Sidebar */}
        <div className="space-y-4">
          <Card className="p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-[var(--info)]" />
              <h2 className="text-lg font-bold">Ask the Match</h2>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Database-grounded AI assistant. Calculates numbers directly from verified match records.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTED_QUESTIONS.map((sq) => (
                <button
                  key={sq}
                  type="button"
                  onClick={() => askMatch(sq)}
                  className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)] hover:border-[var(--info)] hover:text-[var(--text)] cursor-pointer"
                >
                  {sq}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                askMatch();
              }}
              className="space-y-2.5"
            >
              <input
                type="text"
                value={askInput}
                onChange={(e) => setAskInput(e.target.value)}
                placeholder="Ask about top scorer, bowler, run rate..."
                className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 text-sm outline-none focus:border-[var(--info)]"
              />
              <Button type="submit" disabled={askLoading} className="w-full" variant="secondary">
                {askLoading ? "Analyzing..." : "Ask AI"}
              </Button>
            </form>
            {askAnswer && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5 text-sm space-y-1.5">
                <p className="text-[var(--text)]">{askAnswer.answer}</p>
                <p className="text-[11px] text-[var(--text-muted)]">Source: {askAnswer.provider}</p>
              </div>
            )}
          </Card>

          {/* Match Winner Fan Poll */}
          {winnerPoll && (
            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm">Who Will Win?</h3>
                <span className="text-[11px] text-[var(--text-muted)]">{winnerPoll.totalVotes} votes</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {[winnerPoll.teamA, winnerPoll.teamB].map((t) => {
                  const selected = winnerPoll.myVoteTeamId === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => voteWinner(t.id)}
                      className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                        selected
                          ? "border-[var(--accent)] bg-[var(--accent)]/15"
                          : "border-[var(--border)] bg-[var(--bg)] hover:border-[var(--accent)]/50"
                      }`}
                    >
                      <p className="font-extrabold text-sm">{t.shortName}</p>
                      <p className="text-xs text-[var(--text-muted)] tabular-nums">{t.pct}% ({t.votes})</p>
                    </button>
                  );
                })}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
