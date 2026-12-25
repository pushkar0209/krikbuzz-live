"use client";

import { useEffect, useRef, useState } from "react";
import {
  Sparkles,
  BookOpen,
  GitCompare,
  Send,
  BrainCircuit,
  RefreshCw,
  Database,
  Cpu,
  MessageSquareText,
  ShieldCheck,
  Cloud,
  Activity,
  CheckCircle2,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
  Cell,
} from "recharts";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/components/Providers";
import { Badge, Button, Card } from "@/components/ui/Primitives";

interface PlayerOption {
  id: string;
  name: string;
}

interface CompareResult {
  playerA: { name: string; stat: { runs: number; strikeRate: number | null; wickets: number; matches: number } | null };
  playerB: { name: string; stat: { runs: number; strikeRate: number | null; wickets: number; matches: number } | null };
  analysis: string;
  provider: string;
}

interface CopilotMsg {
  role: "user" | "assistant";
  content: string;
  provider?: string;
  model?: string;
  citations?: string[];
}

interface MLPredictResponse {
  matchId: string;
  matchLabel: string;
  battingTeam: string;
  mlWin: {
    modelName: string;
    modelType: string;
    battingTeamWinProb: number;
    bowlingTeamWinProb: number;
    confidence: number;
    pressureIndex: number;
    collapseRisk: "LOW" | "MEDIUM" | "HIGH";
    attributions: Array<{ feature: string; impact: number; value: string }>;
  };
  dlNextOver: {
    modelName: string;
    architecture: string;
    bucketProbabilities: { "0-5": number; "6-10": number; "11+": number };
    predictedBucket: "0-5" | "6-10" | "11+";
    expectedRunsNextOver: number;
    wicketHazardPct: number;
    projectedFinalScore: number;
  };
  commentaryNlp: Array<{
    ball: string;
    text: string;
    nlp: {
      sentiment: "POSITIVE" | "NEUTRAL" | "NEGATIVE";
      polarity: number;
      excitementScore: number;
      intent: string;
    };
  }>;
}

interface NLPAnalyzeResponse {
  text: string;
  analysis: {
    sentiment: "POSITIVE" | "NEUTRAL" | "NEGATIVE";
    polarity: number;
    excitementScore: number;
    intent: string;
    entities: { metrics: string[]; events: string[]; oversMentioned: string[] };
    safety: { riskScore: number; flagged: boolean; reason: string | null };
    tokenCount: number;
  };
}

interface SecurityStatusResponse {
  posture: string;
  policyVersion: string;
  controls: Array<{ name: string; status: string; standard: string }>;
  blockedEventsCount: number;
  recentEvents: Array<{ id: string; timestamp: string; type: string; path: string; detail: string }>;
}

interface CloudTelemetryResponse {
  environment: string;
  runtime: {
    nodeVersion: string;
    platform: string;
    uptimeSec: number;
    memoryRssMb: number;
    heapUsedMb: number;
  };
  services: Array<{ name: string; role: string; status: string; region?: string; latencyMs?: number }>;
  websocket: { totalConnections?: number; activeRooms?: number };
  cicd: { pipeline: string; keepAliveCron: string };
}

function renderFormattedText(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={idx} className="font-semibold text-[var(--text)]">{part.slice(2, -2)}</strong>;
    }
    return <span key={idx}>{part}</span>;
  });
}

const SUGGESTED_COPILOT = [
  "Analyze the current match situation and win probability",
  "Who is the top scorer and best bowler right now?",
  "What strategy should the batting team use next over?",
  "Explain the current target and required run rate",
];

export default function AIStudioPage() {
  const { accessToken } = useAuth();
  const [matchId, setMatchId] = useState<"demo" | "demo-2">("demo");
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<CopilotMsg[]>([]);
  const [asking, setAsking] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const [tactical, setTactical] = useState<{
    brief: string;
    provider: string;
    winProbability: { teamAPct: number; teamBPct: number };
  } | null>(null);
  const [loadingBrief, setLoadingBrief] = useState(false);

  const [players, setPlayers] = useState<PlayerOption[]>([]);
  const [playerAId, setPlayerAId] = useState("");
  const [playerBId, setPlayerBId] = useState("");
  const [compareRes, setCompareRes] = useState<CompareResult | null>(null);

  const [ruleTopic, setRuleTopic] = useState("LBW");
  const [ruleRes, setRuleRes] = useState<{ explanation: string; provider: string } | null>(null);

  const [intelTab, setIntelTab] = useState<"ml" | "nlp" | "security" | "cloud">("ml");
  const [mlData, setMlData] = useState<MLPredictResponse | null>(null);
  const [nlpText, setNlpText] = useState("Massive six over long-on! Unbelievable clutch batting in the death overs!");
  const [nlpRes, setNlpRes] = useState<NLPAnalyzeResponse | null>(null);
  const [secData, setSecData] = useState<SecurityStatusResponse | null>(null);
  const [cloudData, setCloudData] = useState<CloudTelemetryResponse | null>(null);

  const loadIntelligenceSuites = (targetId = matchId) => {
    apiFetch<MLPredictResponse>(`/api/ai/ml/predict/${targetId}`).then(setMlData).catch(() => {});
    apiFetch<SecurityStatusResponse>("/api/security/status").then(setSecData).catch(() => {});
    apiFetch<CloudTelemetryResponse>("/api/cloud/telemetry").then(setCloudData).catch(() => {});
  };

  const loadTacticalBrief = (targetId = matchId) => {
    setLoadingBrief(true);
    apiFetch<{
      brief: string;
      provider: string;
      winProbability: { teamAPct: number; teamBPct: number };
    }>(`/api/ai/tactical-brief/${targetId}`)
      .then(setTactical)
      .catch(() => {})
      .finally(() => setLoadingBrief(false));
  };

  useEffect(() => {
    apiFetch<{ players: PlayerOption[] }>("/api/players?limit=40")
      .then((res) => {
        setPlayers(res.players);
        if (res.players.length >= 2) {
          setPlayerAId(res.players[0].id);
          setPlayerBId(res.players[1].id);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadTacticalBrief(matchId);
    loadIntelligenceSuites(matchId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleCopilot = async (qText?: string) => {
    const q = (qText ?? question).trim();
    if (!q || asking) return;
    setAsking(true);
    const nextHistory = messages.map((m) => ({ role: m.role, content: m.content }));
    setMessages((prev) => [...prev, { role: "user", content: q }]);
    if (!qText) setQuestion("");
    try {
      const res = await apiFetch<{
        answer: string;
        provider: string;
        model: string;
        citations: string[];
      }>("/api/ai/copilot", {
        method: "POST",
        token: accessToken,
        body: JSON.stringify({ message: q, matchId, history: nextHistory.slice(-6) }),
      });
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: res.answer,
          provider: res.provider,
          model: res.model,
          citations: res.citations,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "Unable to reach AI Copilot right now." },
      ]);
    } finally {
      setAsking(false);
    }
  };

  const handleCompare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!playerAId || !playerBId) return;
    const res = await apiFetch<CompareResult>("/api/ai/compare-players", {
      method: "POST",
      token: accessToken,
      body: JSON.stringify({ playerAId, playerBId, format: "T20" }),
    });
    setCompareRes(res);
  };

  const handleTutor = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch<{ explanation: string; provider: string }>("/api/ai/rules-tutor", {
      method: "POST",
      token: accessToken,
      body: JSON.stringify({ topic: ruleTopic }),
    });
    setRuleRes(res);
  };

  const handleNlpAnalyze = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!nlpText.trim()) return;
    try {
      const res = await apiFetch<NLPAnalyzeResponse>("/api/ai/nlp/analyze", {
        method: "POST",
        body: JSON.stringify({ text: nlpText }),
      });
      setNlpRes(res);
    } catch {}
  };

  useEffect(() => {
    handleNlpAnalyze();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const chartData = compareRes
    ? [
        {
          metric: "Runs",
          [compareRes.playerA.name]: compareRes.playerA.stat?.runs ?? 0,
          [compareRes.playerB.name]: compareRes.playerB.stat?.runs ?? 0,
        },
        {
          metric: "Wickets",
          [compareRes.playerA.name]: compareRes.playerA.stat?.wickets ?? 0,
          [compareRes.playerB.name]: compareRes.playerB.stat?.wickets ?? 0,
        },
        {
          metric: "Matches",
          [compareRes.playerA.name]: compareRes.playerA.stat?.matches ?? 0,
          [compareRes.playerB.name]: compareRes.playerB.stat?.matches ?? 0,
        },
      ]
    : [];

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Badge variant="info">Powered by Google Gemini 2.5 Flash • PostgreSQL Grounded</Badge>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight">Krikbuzz AI Studio</h1>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Multi-turn Cricket Copilot with live telemetry, verified Cricsheet stats, and tactical briefs.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[var(--text-muted)]">Match Context:</span>
            <select
              value={matchId}
              onChange={(e) => setMatchId(e.target.value as "demo" | "demo-2")}
              aria-label="Select live match context"
              className="h-9 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold outline-none"
            >
              <option value="demo">Match 1: Demo Live (T20)</option>
              <option value="demo-2">Match 2: Showcase Live (T20)</option>
            </select>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Multi-Turn AI Cricket Copilot */}
          <Card glow className="lg:col-span-7 p-5 sm:p-6 flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BrainCircuit className="h-5 w-5 text-[var(--accent)]" />
                  <h2 className="text-lg font-bold">AI Cricket Copilot</h2>
                </div>
                <Badge variant="success">Multi-Turn + Grounded</Badge>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {SUGGESTED_COPILOT.map((sq) => (
                  <button
                    key={sq}
                    type="button"
                    onClick={() => handleCopilot(sq)}
                    className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--text-muted)] hover:border-[var(--accent)] hover:text-[var(--text)] cursor-pointer transition-colors"
                  >
                    {sq}
                  </button>
                ))}
              </div>

              <div className="h-80 overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4 space-y-3">
                {messages.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-center space-y-2">
                    <Sparkles className="h-7 w-7 text-[var(--info)]" />
                    <p className="text-sm font-semibold">Ask anything about live matches, players, or tactics</p>
                    <p className="text-xs text-[var(--text-muted)] max-w-sm">
                      Copilot grounds every answer in live PostgreSQL deliveries, win probability, and 549+ Cricsheet player profiles.
                    </p>
                  </div>
                ) : (
                  messages.map((m, i) => (
                    <div
                      key={i}
                      className={`rounded-2xl p-3.5 text-sm space-y-2 ${
                        m.role === "user"
                          ? "ml-8 bg-[var(--surface-elevated)] text-[var(--text)] border border-[var(--border)]"
                          : "mr-6 border border-[var(--info)]/30 bg-[var(--surface)]"
                      }`}
                    >
                      <p className="whitespace-pre-line">{renderFormattedText(m.content)}</p>
                      {m.role === "assistant" && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          {m.provider && <Badge variant="info">{m.provider}</Badge>}
                          {(m.citations ?? []).map((c) => (
                            <span
                              key={c}
                              className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 text-[10px] text-[var(--text-muted)]"
                            >
                              <Database className="h-2.5 w-2.5 text-[var(--accent-emerald)]" /> {c}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                )}
                <div ref={chatEndRef} />
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleCopilot();
              }}
              className="flex gap-2"
            >
              <input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about win probability, a player, or next-over strategy..."
                className="h-11 flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 text-sm outline-none focus:border-[var(--accent)]"
              />
              <Button type="submit" disabled={asking} size="lg">
                <Send className="h-4 w-4" /> {asking ? "Thinking..." : "Ask"}
              </Button>
            </form>
          </Card>

          {/* Right Column: Tactical Brief + Player Comparison + Rules Tutor */}
          <div className="lg:col-span-5 space-y-6">
            <Card className="p-5 space-y-3 border-[var(--info)]/30">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-[var(--info)]" />
                  <h2 className="text-base font-bold">Live AI Tactical Brief</h2>
                </div>
                <Button size="sm" variant="outline" onClick={() => loadTacticalBrief()} disabled={loadingBrief}>
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingBrief ? "animate-spin" : ""}`} /> Refresh
                </Button>
              </div>
              {tactical ? (
                <div className="space-y-2.5">
                  <p className="text-xs whitespace-pre-line leading-relaxed text-[var(--text)] rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
                    {renderFormattedText(tactical.brief)}
                  </p>
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                    <span>Win Prob: {tactical.winProbability.teamAPct}% / {tactical.winProbability.teamBPct}%</span>
                    <Badge variant="info">{tactical.provider}</Badge>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[var(--text-muted)]">Generating tactical brief...</p>
              )}
            </Card>

            <Card className="p-5 space-y-4">
              <div className="flex items-center gap-2">
                <GitCompare className="h-5 w-5 text-[var(--accent-emerald)]" />
                <h2 className="text-base font-bold">Player Comparison (T20)</h2>
              </div>
              <form onSubmit={handleCompare} className="grid gap-2.5 sm:grid-cols-3">
                <select
                  value={playerAId}
                  onChange={(e) => setPlayerAId(e.target.value)}
                  className="h-9 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs"
                >
                  {players.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
                <select
                  value={playerBId}
                  onChange={(e) => setPlayerBId(e.target.value)}
                  className="h-9 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs"
                >
                  {players.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
                <Button type="submit" size="sm">Compare</Button>
              </form>
              {compareRes && (
                <div className="space-y-3">
                  <p className="text-xs rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
                    {compareRes.analysis}
                  </p>
                  <div className="h-40 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData}>
                        <XAxis dataKey="metric" tick={{ fill: "var(--text-muted)", fontSize: 11 }} />
                        <YAxis tick={{ fill: "var(--text-muted)", fontSize: 11 }} />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey={compareRes.playerA.name} fill="#34d399" radius={[4, 4, 0, 0]} />
                        <Bar dataKey={compareRes.playerB.name} fill="#60a5fa" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </Card>

            <Card className="p-5 space-y-3">
              <div className="flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-[var(--warning)]" />
                <h2 className="text-base font-bold">Cricket Rules Tutor</h2>
              </div>
              <form onSubmit={handleTutor} className="flex gap-2">
                <input
                  value={ruleTopic}
                  onChange={(e) => setRuleTopic(e.target.value)}
                  placeholder="LBW, Powerplay, DLS..."
                  className="h-9 flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-xs outline-none"
                />
                <Button type="submit" size="sm" variant="secondary">Explain</Button>
              </form>
              {ruleRes && (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 space-y-1">
                  <p className="text-xs">{ruleRes.explanation}</p>
                  <Badge variant="info">{ruleRes.provider}</Badge>
                </div>
              )}
            </Card>
          </div>
        </div>

        {/* Advanced Engineering Suite: ML, Deep Learning, NLP, Cybersecurity, Cloud */}
        <Card className="p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">Full-Stack AI, ML/DL, NLP, Cybersecurity &amp; Cloud Telemetry</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Live production inference pipelines, zero-trust WAF controls, and multi-cloud infrastructure monitoring.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: "ml", label: "ML & Deep Learning", icon: Cpu },
                { id: "nlp", label: "NLP Pipeline", icon: MessageSquareText },
                { id: "security", label: "Cybersecurity", icon: ShieldCheck },
                { id: "cloud", label: "Cloud & DevOps", icon: Cloud },
              ].map((t) => {
                const Icon = t.icon;
                const active = intelTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setIntelTab(t.id as typeof intelTab)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? "bg-[var(--accent)] text-black"
                        : "border border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" /> {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          {intelTab === "ml" && (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold">ML Logistic Win Probability + Feature Attribution</h3>
                    <p className="text-[11px] text-[var(--text-muted)]">{mlData?.mlWin.modelName ?? "krikbuzz-logit-v2"} • {mlData?.matchLabel ?? matchId}</p>
                  </div>
                  {mlData && (
                    <Badge variant={mlData.mlWin.collapseRisk === "HIGH" ? "danger" : mlData.mlWin.collapseRisk === "MEDIUM" ? "warning" : "success"}>
                      Collapse Risk: {mlData.mlWin.collapseRisk}
                    </Badge>
                  )}
                </div>
                {mlData ? (
                  <>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5">
                        <p className="text-[10px] text-[var(--text-muted)]">{mlData.battingTeam} Win</p>
                        <p className="text-lg font-extrabold text-[var(--accent-emerald)]">{mlData.mlWin.battingTeamWinProb}%</p>
                      </div>
                      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5">
                        <p className="text-[10px] text-[var(--text-muted)]">Pressure Index</p>
                        <p className="text-lg font-extrabold">{mlData.mlWin.pressureIndex}</p>
                      </div>
                      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5">
                        <p className="text-[10px] text-[var(--text-muted)]">Model Confidence</p>
                        <p className="text-lg font-extrabold text-[var(--info)]">{mlData.mlWin.confidence}%</p>
                      </div>
                    </div>
                    <div className="h-44 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={mlData.mlWin.attributions} layout="vertical" margin={{ left: 20 }}>
                          <XAxis type="number" tick={{ fill: "var(--text-muted)", fontSize: 10 }} />
                          <YAxis type="category" dataKey="feature" width={110} tick={{ fill: "var(--text-muted)", fontSize: 10 }} />
                          <Tooltip />
                          <Bar dataKey="impact" radius={[0, 4, 4, 0]}>
                            {mlData.mlWin.attributions.map((entry, idx) => (
                              <Cell key={idx} fill={entry.impact >= 0 ? "#34d399" : "#f87171"} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-[var(--text-muted)]">Running ML inference...</p>
                )}
              </div>

              <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold">Deep Learning 2-Layer MLP Next-Over Predictor</h3>
                    <p className="text-[11px] text-[var(--text-muted)]">{mlData?.dlNextOver.architecture ?? "2-Layer MLP (8->16->8->3 Softmax)"}</p>
                  </div>
                  {mlData && <Badge variant="info">Predicted: {mlData.dlNextOver.predictedBucket} runs</Badge>}
                </div>
                {mlData ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5">
                        <p className="text-[10px] text-[var(--text-muted)]">Expected Next Over</p>
                        <p className="text-lg font-extrabold text-[var(--accent)]">{mlData.dlNextOver.expectedRunsNextOver} runs</p>
                      </div>
                      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5">
                        <p className="text-[10px] text-[var(--text-muted)]">Wicket Hazard</p>
                        <p className="text-lg font-extrabold text-[var(--warning)]">{mlData.dlNextOver.wicketHazardPct}%</p>
                      </div>
                      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5">
                        <p className="text-[10px] text-[var(--text-muted)]">DL Projected Score</p>
                        <p className="text-lg font-extrabold">{mlData.dlNextOver.projectedFinalScore}</p>
                      </div>
                    </div>
                    <div className="space-y-2.5 pt-1">
                      {(["0-5", "6-10", "11+"] as const).map((bucket) => {
                        const pct = mlData.dlNextOver.bucketProbabilities[bucket];
                        return (
                          <div key={bucket} className="space-y-1">
                            <div className="flex justify-between text-xs">
                              <span className="font-semibold">Bucket {bucket} runs</span>
                              <span className="text-[var(--text-muted)]">{pct}% Softmax</span>
                            </div>
                            <div className="h-2.5 w-full rounded-full bg-[var(--surface)] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[var(--accent-emerald)] transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[var(--text-muted)]">Running Neural Net forward pass...</p>
                )}
              </div>
            </div>
          )}

          {intelTab === "nlp" && (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4 space-y-3">
                <h3 className="text-sm font-bold">Interactive Cricket NLP Analyzer</h3>
                <form onSubmit={handleNlpAnalyze} className="flex gap-2">
                  <input
                    value={nlpText}
                    onChange={(e) => setNlpText(e.target.value)}
                    placeholder="Enter commentary or fan message..."
                    className="h-9 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs outline-none"
                  />
                  <Button type="submit" size="sm">Analyze</Button>
                </form>
                {nlpRes && (
                  <div className="grid grid-cols-2 gap-2.5 pt-2 text-xs">
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5">
                      <span className="text-[10px] text-[var(--text-muted)]">Sentiment &amp; Polarity</span>
                      <p className="font-bold">{nlpRes.analysis.sentiment} ({nlpRes.analysis.polarity})</p>
                    </div>
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5">
                      <span className="text-[10px] text-[var(--text-muted)]">Excitement Score</span>
                      <p className="font-bold text-[var(--accent)]">{nlpRes.analysis.excitementScore} / 100</p>
                    </div>
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5">
                      <span className="text-[10px] text-[var(--text-muted)]">Detected Intent</span>
                      <p className="font-bold">{nlpRes.analysis.intent}</p>
                    </div>
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5">
                      <span className="text-[10px] text-[var(--text-muted)]">Safety / Injection Risk</span>
                      <p className="font-bold text-[var(--accent-emerald)]">{nlpRes.analysis.safety.riskScore}/100 ({nlpRes.analysis.safety.flagged ? "FLAGGED" : "CLEAN"})</p>
                    </div>
                    <div className="col-span-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5">
                      <span className="text-[10px] text-[var(--text-muted)]">Extracted Cricket Entities</span>
                      <p className="font-medium">
                        Events: {nlpRes.analysis.entities.events.join(", ") || "none"} • Metrics: {nlpRes.analysis.entities.metrics.join(", ") || "none"}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4 space-y-3">
                <h3 className="text-sm font-bold">Live Commentary NLP Stream ({mlData?.matchLabel ?? matchId})</h3>
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {(mlData?.commentaryNlp ?? []).map((item, idx) => (
                    <div key={idx} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold">Over {item.ball}</span>
                        <div className="flex items-center gap-1.5">
                          <Badge variant={item.nlp.sentiment === "POSITIVE" ? "success" : item.nlp.sentiment === "NEGATIVE" ? "danger" : "info"}>
                            {item.nlp.sentiment}
                          </Badge>
                          <span className="text-[10px] text-[var(--text-muted)]">Excitement {item.nlp.excitementScore}</span>
                        </div>
                      </div>
                      <p className="text-[var(--text-muted)]">{item.text}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {intelTab === "security" && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {(secData?.controls ?? []).map((ctrl) => (
                <div key={ctrl.name} className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Badge variant="success">{ctrl.status}</Badge>
                    <span className="text-[10px] font-mono text-[var(--text-muted)]">{ctrl.standard}</span>
                  </div>
                  <p className="text-xs font-semibold">{ctrl.name}</p>
                </div>
              ))}
              <div className="sm:col-span-2 lg:col-span-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[var(--accent-emerald)]" />
                  <span>Policy: <strong>{secData?.policyVersion ?? "Krikbuzz-ZeroTrust-v1"}</strong> • Posture: <strong>{secData?.posture ?? "HARDENED"}</strong></span>
                </div>
                <span className="text-[var(--text-muted)]">Blocked WAF Threats (Runtime): {secData?.blockedEventsCount ?? 0}</span>
              </div>
            </div>
          )}

          {intelTab === "cloud" && (
            <div className="space-y-4">
              {cloudData && (
                <div className="grid gap-3 sm:grid-cols-4">
                  <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3">
                    <p className="text-[10px] text-[var(--text-muted)]">Node Runtime</p>
                    <p className="text-sm font-bold">{cloudData.runtime.nodeVersion}</p>
                  </div>
                  <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3">
                    <p className="text-[10px] text-[var(--text-muted)]">Container Memory (RSS)</p>
                    <p className="text-sm font-bold">{cloudData.runtime.memoryRssMb} MB</p>
                  </div>
                  <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3">
                    <p className="text-[10px] text-[var(--text-muted)]">Container Uptime</p>
                    <p className="text-sm font-bold">{cloudData.runtime.uptimeSec}s</p>
                  </div>
                  <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3">
                    <p className="text-[10px] text-[var(--text-muted)]">WebSocket Clients</p>
                    <p className="text-sm font-bold">{cloudData.websocket.totalConnections ?? 0} active</p>
                  </div>
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {(cloudData?.services ?? []).map((svc) => (
                  <div key={svc.name} className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold flex items-center gap-1.5">
                        <Activity className="h-3.5 w-3.5 text-[var(--accent-emerald)]" /> {svc.name}
                      </span>
                      <Badge variant={svc.status === "OPERATIONAL" || svc.status === "CONNECTED" || svc.status === "CONFIGURED" ? "success" : "info"}>
                        {svc.status}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)]">{svc.role}</p>
                    {typeof svc.latencyMs === "number" && (
                      <p className="text-[10px] text-[var(--accent)]">DB Ping Latency: {svc.latencyMs} ms</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      </main>
      <Footer />
    </div>
  );
}
