"use client";

import { useEffect, useState } from "react";
import { Sparkles, BookOpen, GitCompare, Send } from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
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

const SUGGESTED_ASK = [
  "Who is the top scorer?",
  "Who is the best bowler?",
  "What is the current run rate?",
  "What is the match summary?",
];

export default function AIStudioPage() {
  const { accessToken } = useAuth();
  const [question, setQuestion] = useState("Who is the top scorer?");
  const [messages, setMessages] = useState<Array<{ role: "user" | "ai"; text: string; provider?: string }>>([]);
  const [asking, setAsking] = useState(false);

  const [players, setPlayers] = useState<PlayerOption[]>([]);
  const [playerAId, setPlayerAId] = useState("");
  const [playerBId, setPlayerBId] = useState("");
  const [compareRes, setCompareRes] = useState<CompareResult | null>(null);

  const [ruleTopic, setRuleTopic] = useState("LBW");
  const [ruleRes, setRuleRes] = useState<{ explanation: string; provider: string } | null>(null);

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

  const handleAsk = async (qText?: string) => {
    const q = (qText ?? question).trim();
    if (!q) return;
    setAsking(true);
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    if (!qText) setQuestion("");
    try {
      const res = await apiFetch<{ answer: string; provider: string }>("/api/matches/demo/ask", {
        method: "POST",
        token: accessToken,
        body: JSON.stringify({ question: q }),
      });
      setMessages((prev) => [...prev, { role: "ai", text: res.answer, provider: res.provider }]);
    } catch {
      setMessages((prev) => [...prev, { role: "ai", text: "Unable to reach AI service right now." }]);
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
        <div>
          <Badge variant="info">Database-Grounded Cricket AI</Badge>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight">Krikbuzz AI Studio</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Every numerical answer is computed from verified PostgreSQL records before generation.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Conversational Ask the Match */}
          <Card className="lg:col-span-6 p-6 flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-[var(--info)]" />
                <h2 className="text-lg font-bold">Ask the Live Match</h2>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SUGGESTED_ASK.map((sq) => (
                  <button
                    key={sq}
                    type="button"
                    onClick={() => handleAsk(sq)}
                    className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-xs text-[var(--text-muted)] hover:border-[var(--info)] hover:text-[var(--text)] cursor-pointer"
                  >
                    {sq}
                  </button>
                ))}
              </div>
              <div className="h-64 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5 space-y-3">
                {messages.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)] text-center py-16">
                    Ask a question about the live demo match to begin.
                  </p>
                ) : (
                  messages.map((m, i) => (
                    <div
                      key={i}
                      className={`rounded-xl p-3 text-sm ${
                        m.role === "user"
                          ? "ml-8 bg-[var(--surface-elevated)] text-[var(--text)]"
                          : "mr-8 border border-[var(--border)] bg-[var(--surface)]"
                      }`}
                    >
                      <p>{m.text}</p>
                      {m.provider && (
                        <p className="mt-1 text-[10px] text-[var(--text-muted)]">Source: {m.provider}</p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAsk();
              }}
              className="flex gap-2"
            >
              <input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about top scorer, run rate, wickets..."
                className="h-10 flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 text-sm outline-none"
              />
              <Button type="submit" disabled={asking}>
                <Send className="h-4 w-4" /> Ask
              </Button>
            </form>
          </Card>

          {/* Player Comparison + Rules Tutor */}
          <div className="lg:col-span-6 space-y-6">
            <Card className="p-6 space-y-4">
              <div className="flex items-center gap-2">
                <GitCompare className="h-5 w-5 text-[var(--accent-emerald)]" />
                <h2 className="text-lg font-bold">Player Comparison (T20)</h2>
              </div>
              <form onSubmit={handleCompare} className="grid gap-3 sm:grid-cols-3">
                <select
                  value={playerAId}
                  onChange={(e) => setPlayerAId(e.target.value)}
                  className="h-10 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-xs"
                >
                  {players.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
                <select
                  value={playerBId}
                  onChange={(e) => setPlayerBId(e.target.value)}
                  className="h-10 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-xs"
                >
                  {players.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
                <Button type="submit" size="md">Compare</Button>
              </form>
              {compareRes && (
                <div className="space-y-4">
                  <p className="text-sm rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
                    {compareRes.analysis}
                  </p>
                  <div className="h-44 w-full">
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

            <Card className="p-6 space-y-4">
              <div className="flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-[var(--warning)]" />
                <h2 className="text-lg font-bold">Cricket Rules Tutor</h2>
              </div>
              <form onSubmit={handleTutor} className="flex gap-2">
                <input
                  value={ruleTopic}
                  onChange={(e) => setRuleTopic(e.target.value)}
                  placeholder="LBW, Powerplay, DLS..."
                  className="h-10 flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 text-sm outline-none"
                />
                <Button type="submit" variant="secondary">Explain</Button>
              </form>
              {ruleRes && (
                <p className="text-sm rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
                  {ruleRes.explanation}
                </p>
              )}
            </Card>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
