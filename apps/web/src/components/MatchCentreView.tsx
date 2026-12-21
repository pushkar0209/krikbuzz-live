"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Radio, MessageSquare, Sparkles, Target, BarChart3, ClipboardList, Send, WifiOff, RefreshCw } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "./Providers";
import { useMatchSocket } from "@/hooks/useMatchSocket";

export type MatchTab = "overview" | "scorecard" | "commentary" | "statistics" | "predictions" | "chat";

interface MatchDetail {
  id: string;
  format: string;
  status: string;
  startDate: string;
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
    }>;
    wickets: Array<{
      id: string;
      wicketNo: number;
      teamScore: number;
      overDecimal: number;
      playerOut: { name: string };
      kind: string;
    }>;
  }>;
}

export function MatchCentreView({ matchId, initialTab = "overview" }: { matchId: string; initialTab?: MatchTab }) {
  const { accessToken, user } = useAuth();
  const [match, setMatch] = useState<MatchDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [isCachedOffline, setIsCachedOffline] = useState(false);
  const [tab, setTab] = useState<MatchTab>(initialTab);

  // Predictions state
  const [predInnings, setPredInnings] = useState(1);
  const [predOver, setPredOver] = useState(1);
  const [predBucket, setPredBucket] = useState<"0-5" | "6-10" | "11+">("6-10");
  const [predMsg, setPredMsg] = useState<string | null>(null);

  // Chat state
  const [chatInput, setChatInput] = useState("");
  const [chatError, setChatError] = useState<string | null>(null);

  // Ask AI state
  const [askInput, setAskInput] = useState("");
  const [askAnswer, setAskAnswer] = useState<{ answer: string; provider: string } | null>(null);
  const [askLoading, setAskLoading] = useState(false);

  const isLive = match?.status === "LIVE" || matchId === "demo";
  const { connected, balls, commentaries, chatMessages, setChatMessages } = useMatchSocket(matchId, isLive);

  const loadMatch = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ match: MatchDetail }>(`/api/v1/matches/${matchId}`);
      setMatch(res.match);
      setIsCachedOffline(false);
      localStorage.setItem(`kb_cached_match_${matchId}`, JSON.stringify(res.match));
    } catch {
      const cached = localStorage.getItem(`kb_cached_match_${matchId}`);
      if (cached) {
        setMatch(JSON.parse(cached));
        setIsCachedOffline(true);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMatch();
    apiFetch<{ messages: typeof chatMessages }>(`/api/matches/${matchId}/chat`)
      .then((res) => setChatMessages(res.messages))
      .catch(() => {});
  }, [matchId]);

  // Refresh scorecard periodically when live balls arrive
  useEffect(() => {
    if (balls.length > 0) {
      apiFetch<{ match: MatchDetail }>(`/api/v1/matches/${matchId}`)
        .then((res) => {
          setMatch(res.match);
          localStorage.setItem(`kb_cached_match_${matchId}`, JSON.stringify(res.match));
        })
        .catch(() => {});
    }
  }, [balls.length, matchId]);

  const submitPrediction = async (e: React.FormEvent) => {
    e.preventDefault();
    setPredMsg(null);
    if (!accessToken) {
      setPredMsg("Please log in to submit over predictions.");
      return;
    }
    try {
      await apiFetch(`/api/matches/${matchId}/predictions`, {
        method: "POST",
        token: accessToken,
        body: JSON.stringify({ innings: predInnings, over: predOver, bucket: predBucket }),
      });
      setPredMsg(`Prediction locked for Innings ${predInnings}, Over ${predOver + 1}: ${predBucket} runs!`);
    } catch (err) {
      setPredMsg(err instanceof ApiError ? err.message : "Failed to submit prediction");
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
      setChatError(err instanceof ApiError ? err.message : "Failed to send message");
    }
  };

  const askMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!askInput.trim()) return;
    setAskLoading(true);
    try {
      const res = await apiFetch<{ answer: string; provider: string }>(`/api/matches/${matchId}/ask`, {
        method: "POST",
        token: accessToken,
        body: JSON.stringify({ question: askInput.trim() }),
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
      <div className="mx-auto max-w-7xl px-4 py-8 space-y-4">
        <div className="h-32 rounded-2xl animate-pulse bg-slate-800/60" />
        <div className="h-64 rounded-2xl animate-pulse bg-slate-800/60" />
      </div>
    );
  }

  if (!match) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center">
        <p className="text-lg font-semibold">Match not found</p>
        <Link href="/matches" className="mt-4 inline-block text-sm text-emerald-400 underline">
          Browse all matches
        </Link>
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

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-6">
      {/* Match Header */}
      <div className="rounded-2xl border p-6" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-400">
            <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-emerald-400">{match.competition.shortName}</span>
            <span>{match.format}</span>
            {match.venue && <span>• {match.venue.name}{match.venue.city ? `, ${match.venue.city}` : ""}</span>}
          </div>
          <div className="flex items-center gap-2">
            {isCachedOffline && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-3 py-1 text-xs font-semibold text-amber-300">
                <WifiOff className="w-3.5 h-3.5" /> Offline Cached Scorecard
              </span>
            )}
            {isLive && (
              <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${connected ? "bg-emerald-500/20 text-emerald-400" : "bg-slate-700 text-slate-300"}`}>
                <span className={`h-2 w-2 rounded-full ${connected ? "bg-emerald-400 animate-pulse" : "bg-slate-400"}`} />
                {connected ? "LIVE WS" : "CONNECTING"}
              </span>
            )}
            <button
              onClick={loadMatch}
              aria-label="Refresh match"
              className="rounded-lg border p-1.5 hover:bg-slate-800/50"
              style={{ borderColor: "var(--border)" }}
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        <h1 className="mt-3 text-2xl sm:text-3xl font-bold">
          {match.teamA.name} <span className="text-slate-500">vs</span> {match.teamB.name}
        </h1>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {match.innings.map((inn) => (
            <div key={inn.id} className="rounded-xl border p-4" style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}>
              <div className="flex items-baseline justify-between">
                <span className="font-semibold text-slate-300">{inn.battingTeam.name}</span>
                <span className="text-2xl font-extrabold text-emerald-400">
                  {inn.totalRuns}/{inn.totalWickets}
                  <span className="ml-2 text-sm font-normal text-slate-400">({inn.totalOvers} ov)</span>
                </span>
              </div>
              {inn.targetRuns && <p className="mt-1 text-xs text-sky-400">Target: {inn.targetRuns}</p>}
            </div>
          ))}
        </div>

        {match.outcomeText && (
          <p className="mt-3 text-sm font-medium text-emerald-400">{match.outcomeText}</p>
        )}

        {/* Recent Balls Strip */}
        {recentBalls.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold uppercase text-slate-400 mr-2">Recent:</span>
            {recentBalls.slice(0, 12).map((b) => (
              <span
                key={b.seq}
                className={`inline-flex h-7 min-w-7 items-center justify-center rounded-md px-1.5 text-xs font-bold ${
                  b.isWicket
                    ? "bg-rose-500 text-white"
                    : b.isSix
                    ? "bg-sky-500 text-white"
                    : b.isFour
                    ? "bg-emerald-500 text-white"
                    : "bg-slate-800 text-slate-200"
                }`}
              >
                {b.isWicket ? "W" : b.wides > 0 ? `${b.totalRuns}wd` : b.noballs > 0 ? `${b.totalRuns}nb` : b.totalRuns}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b pb-3" style={{ borderColor: "var(--border)" }}>
        {tabs.map((t) => (
          <Link
            key={t.id}
            href={t.href}
            onClick={(e) => {
              e.preventDefault();
              setTab(t.id);
              window.history.replaceState(null, "", t.href);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
              tab === t.id
                ? "bg-emerald-600 text-white"
                : "text-slate-400 hover:bg-slate-800/60 hover:text-white"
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
          {(tab === "overview" || tab === "scorecard") && (
            <div className="space-y-6">
              {match.innings.map((inn) => (
                <div key={inn.id} className="rounded-2xl border p-5" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
                  <h2 className="text-lg font-bold mb-3">
                    {inn.battingTeam.name} — {inn.totalRuns}/{inn.totalWickets} ({inn.totalOvers} ov)
                  </h2>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b text-left text-xs text-slate-400" style={{ borderColor: "var(--border)" }}>
                          <th className="py-2">Batter</th>
                          <th className="py-2 text-right">R</th>
                          <th className="py-2 text-right">B</th>
                          <th className="py-2 text-right">4s</th>
                          <th className="py-2 text-right">6s</th>
                          <th className="py-2 text-right">SR</th>
                        </tr>
                      </thead>
                      <tbody>
                        {inn.battingCards.map((b) => (
                          <tr key={b.id} className="border-b border-slate-800/50">
                            <td className="py-2">
                              <Link href={`/players/${b.player.id}`} className="font-medium hover:text-emerald-400">
                                {b.player.name} {b.isNotOut ? "*" : ""}
                              </Link>
                              {b.dismissalText && <p className="text-xs text-slate-400">{b.dismissalText}</p>}
                            </td>
                            <td className="py-2 text-right font-bold">{b.runs}</td>
                            <td className="py-2 text-right text-slate-400">{b.balls}</td>
                            <td className="py-2 text-right text-slate-400">{b.fours}</td>
                            <td className="py-2 text-right text-slate-400">{b.sixes}</td>
                            <td className="py-2 text-right text-slate-400">{b.strikeRate.toFixed(1)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="mt-3 text-xs text-slate-400">
                    Extras: {inn.extrasTotal} (wd {inn.wides}, nb {inn.noballs}, b {inn.byes}, lb {inn.legbyes})
                  </p>
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b text-left text-xs text-slate-400" style={{ borderColor: "var(--border)" }}>
                          <th className="py-2">Bowler</th>
                          <th className="py-2 text-right">O</th>
                          <th className="py-2 text-right">M</th>
                          <th className="py-2 text-right">R</th>
                          <th className="py-2 text-right">W</th>
                          <th className="py-2 text-right">Econ</th>
                        </tr>
                      </thead>
                      <tbody>
                        {inn.bowlingCards.map((bw) => (
                          <tr key={bw.id} className="border-b border-slate-800/50">
                            <td className="py-2">
                              <Link href={`/players/${bw.player.id}`} className="font-medium hover:text-emerald-400">
                                {bw.player.name}
                              </Link>
                            </td>
                            <td className="py-2 text-right">{bw.overs}</td>
                            <td className="py-2 text-right text-slate-400">{bw.maidens}</td>
                            <td className="py-2 text-right text-slate-400">{bw.runsConceded}</td>
                            <td className="py-2 text-right font-bold text-emerald-400">{bw.wickets}</td>
                            <td className="py-2 text-right text-slate-400">{bw.economy.toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}

          {(tab === "overview" || tab === "commentary") && (
            <div className="rounded-2xl border p-5" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
              <h2 className="text-lg font-bold mb-3">Ball-by-Ball Commentary</h2>
              {recentBalls.length === 0 ? (
                <p className="text-sm text-slate-400">No live deliveries streamed yet for this view.</p>
              ) : (
                <div className="space-y-3">
                  {recentBalls.map((b) => (
                    <div key={b.seq} className="rounded-xl border p-3 text-sm" style={{ borderColor: "var(--border)" }}>
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span className="font-bold text-emerald-400">
                          Inn {b.inningsNumber} • {b.overNumber}.{b.ballInOver}
                        </span>
                        <span>{b.bowler} to {b.batter}</span>
                      </div>
                      <p className="mt-1 text-slate-200">
                        {commentaries[b.seq] ?? `${b.batter} scores ${b.totalRuns} run(s).`}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "statistics" && (
            <div className="rounded-2xl border p-5 space-y-4" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
              <h2 className="text-lg font-bold">Match Statistics & Fall of Wickets</h2>
              {match.innings.map((inn) => (
                <div key={inn.id} className="space-y-2">
                  <h3 className="font-semibold text-emerald-400">{inn.battingTeam.name}</h3>
                  {inn.wickets.length === 0 ? (
                    <p className="text-xs text-slate-400">No wickets fallen.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {inn.wickets.map((w) => (
                        <span key={w.id} className="rounded-lg border px-2.5 py-1 text-xs" style={{ borderColor: "var(--border)" }}>
                          {w.wicketNo}-{w.teamScore} ({w.playerOut.name}, {w.overDecimal} ov)
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {tab === "predictions" && (
            <div className="rounded-2xl border p-5 space-y-4" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
              <h2 className="text-lg font-bold">Over Run-Bucket Predictions</h2>
              <p className="text-sm text-slate-400">
                Predict runs in an upcoming over: <strong>10 pts</strong> exact bucket, <strong>3 pts</strong> adjacent bucket. Locks when over begins.
              </p>
              <form onSubmit={submitPrediction} className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Innings</label>
                  <input
                    type="number"
                    min={1}
                    max={4}
                    value={predInnings}
                    onChange={(e) => setPredInnings(Number(e.target.value))}
                    className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm"
                    style={{ borderColor: "var(--border)" }}
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Over (0-indexed)</label>
                  <input
                    type="number"
                    min={0}
                    max={49}
                    value={predOver}
                    onChange={(e) => setPredOver(Number(e.target.value))}
                    className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm"
                    style={{ borderColor: "var(--border)" }}
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Bucket</label>
                  <select
                    value={predBucket}
                    onChange={(e) => setPredBucket(e.target.value as "0-5" | "6-10" | "11+")}
                    className="w-full rounded-lg border bg-slate-900 px-3 py-2 text-sm"
                    style={{ borderColor: "var(--border)" }}
                  >
                    <option value="0-5">0-5 runs</option>
                    <option value="6-10">6-10 runs</option>
                    <option value="11+">11+ runs</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <button type="submit" className="w-full rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500">
                    Lock Prediction
                  </button>
                </div>
              </form>
              {predMsg && <p className="text-sm text-sky-400">{predMsg}</p>}
            </div>
          )}

          {tab === "chat" && (
            <div className="rounded-2xl border p-5 space-y-4" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
              <h2 className="text-lg font-bold">Realtime Fan Chat</h2>
              <div className="h-72 overflow-y-auto space-y-2 rounded-xl border p-3" style={{ borderColor: "var(--border)" }}>
                {chatMessages.length === 0 ? (
                  <p className="text-sm text-slate-400">No messages yet. Start the conversation!</p>
                ) : (
                  chatMessages.map((m) => (
                    <div key={m.id} className="text-sm">
                      <span className="font-semibold text-emerald-400">{m.user.displayName}: </span>
                      <span className="text-slate-200">{m.content}</span>
                    </div>
                  ))
                )}
              </div>
              <form onSubmit={sendChat} className="flex gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={user ? "Cheer for your team..." : "Log in to chat..."}
                  className="flex-1 rounded-lg border bg-transparent px-3 py-2 text-sm"
                  style={{ borderColor: "var(--border)" }}
                />
                <button type="submit" className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500">
                  <Send className="w-4 h-4" /> Send
                </button>
              </form>
              {chatError && <p className="text-xs text-rose-400">{chatError}</p>}
            </div>
          )}
        </div>

        {/* Ask the Match AI Sidebar */}
        <div className="space-y-6">
          <div className="rounded-2xl border p-5 space-y-4" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-sky-400" />
              <h2 className="text-lg font-bold">Ask the Match</h2>
            </div>
            <p className="text-xs text-slate-400">
              Database-grounded AI intelligence. Ask about top scorer, best bowler, run rate, or match summary.
            </p>
            <form onSubmit={askMatch} className="space-y-2">
              <input
                type="text"
                value={askInput}
                onChange={(e) => setAskInput(e.target.value)}
                placeholder="Who is the top scorer?"
                className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm"
                style={{ borderColor: "var(--border)" }}
              />
              <button
                type="submit"
                disabled={askLoading}
                className="w-full rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-500 disabled:opacity-60"
              >
                {askLoading ? "Analyzing..." : "Ask AI"}
              </button>
            </form>
            {askAnswer && (
              <div className="rounded-xl border p-3 text-sm space-y-1" style={{ borderColor: "var(--border)" }}>
                <p className="text-slate-200">{askAnswer.answer}</p>
                <p className="text-[11px] text-slate-500">Source: {askAnswer.provider}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
