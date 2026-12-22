"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Shield,
  Play,
  Pause,
  RotateCcw,
  StepForward,
  Users,
  Flag,
  Activity,
  FileText,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { useAuth } from "@/components/Providers";
import { useToast } from "@/components/ui/Toast";
import { apiFetch } from "@/lib/api";
import { Badge, Button, Card, EmptyState, Skeleton, StatTile } from "@/components/ui/Primitives";

interface AdminOverview {
  counts: {
    users: number;
    matches: number;
    deliveries: number;
    predictions: number;
    chatMessages: number;
    aiInteractions: number;
    openReports: number;
  };
  health: {
    redis: string;
    websocket: { totalConnections: number; rooms: Record<string, number> };
    ai: { geminiConfigured: boolean; groqConfigured: boolean };
  };
  simulatorState: {
    isRunning: boolean;
    isPaused: boolean;
    sequenceNo: number;
    currentInnings: number;
    currentOver: number;
  } | null;
  providers: Array<{ name: string; configured: boolean; status: string; message: string }>;
  recentAudit: Array<{ id: string; action: string; entityType: string; entityId: string | null; createdAt: string }>;
}

interface AdminUser {
  id: string;
  email: string;
  username: string;
  displayName: string;
  role: "FAN" | "MODERATOR" | "ADMIN";
  reputation: number;
}

interface ModReport {
  id: string;
  reason: string;
  status: string;
  createdAt: string;
  message: { content: string; user: { displayName: string; username: string } };
  reporter: { username: string };
}

export default function AdminPage() {
  const { user, accessToken } = useAuth();
  const { toast } = useToast();
  const [tab, setTab] = useState<"overview" | "users" | "reports" | "audit">("overview");
  const [simTarget, setSimTarget] = useState<"demo" | "demo-2">("demo");

  const overviewQuery = useQuery({
    queryKey: ["admin", "overview"],
    enabled: Boolean(accessToken && user?.role === "ADMIN"),
    queryFn: () => apiFetch<AdminOverview>("/api/admin/overview", { token: accessToken }),
    refetchInterval: 10_000,
  });

  const usersQuery = useQuery({
    queryKey: ["admin", "users"],
    enabled: Boolean(accessToken && user?.role === "ADMIN" && tab === "users"),
    queryFn: () => apiFetch<{ users: AdminUser[] }>("/api/admin/users", { token: accessToken }),
  });

  const reportsQuery = useQuery({
    queryKey: ["admin", "reports"],
    enabled: Boolean(accessToken && user?.role === "ADMIN" && tab === "reports"),
    queryFn: () => apiFetch<{ reports: ModReport[] }>("/api/admin/reports", { token: accessToken }),
  });

  const simAction = async (action: "step" | "pause" | "resume" | "reset") => {
    if (!accessToken) return;
    await apiFetch(`/api/matches/${simTarget}/simulate`, {
      method: "POST",
      token: accessToken,
      body: JSON.stringify({ action }),
    });
    toast({ type: "success", title: `Simulator (${simTarget})`, message: `Executed "${action}"` });
    overviewQuery.refetch();
  };

  const updateUserRole = async (id: string, role: "FAN" | "MODERATOR" | "ADMIN") => {
    if (!accessToken) return;
    await apiFetch(`/api/admin/users/${id}/role`, {
      method: "PATCH",
      token: accessToken,
      body: JSON.stringify({ role }),
    });
    toast({ type: "success", title: "Role updated", message: `Assigned role ${role}` });
    usersQuery.refetch();
  };

  const resolveReport = async (id: string, status: "RESOLVED" | "DISMISSED", hideMessage: boolean) => {
    if (!accessToken) return;
    await apiFetch(`/api/admin/reports/${id}`, {
      method: "PATCH",
      token: accessToken,
      body: JSON.stringify({ status, hideMessage }),
    });
    toast({ type: "success", title: "Report updated", message: status });
    reportsQuery.refetch();
    overviewQuery.refetch();
  };

  if (!user || user.role !== "ADMIN") {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-1 flex items-center justify-center p-8">
          <EmptyState
            icon={<Shield className="h-6 w-6 text-rose-400" />}
            title="Admin Authorization Required"
            description="Sign in with an ADMIN account to access simulator controls, user management, and moderation."
          />
        </main>
        <Footer />
      </div>
    );
  }

  const overview = overviewQuery.data;

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Badge variant="warning">Protected Control Plane</Badge>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight">Admin Dashboard</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { id: "overview", label: "Overview & Simulator", icon: <Activity className="h-3.5 w-3.5" /> },
              { id: "users", label: "Users & Roles", icon: <Users className="h-3.5 w-3.5" /> },
              { id: "reports", label: `Reports (${overview?.counts.openReports ?? 0})`, icon: <Flag className="h-3.5 w-3.5" /> },
              { id: "audit", label: "Audit Logs", icon: <FileText className="h-3.5 w-3.5" /> },
            ].map((t) => (
              <Button
                key={t.id}
                size="sm"
                variant={tab === t.id ? "primary" : "outline"}
                onClick={() => setTab(t.id as typeof tab)}
              >
                {t.icon} {t.label}
              </Button>
            ))}
          </div>
        </div>

        {tab === "overview" && (
          <div className="space-y-6">
            <Card className="p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold">Live Demo Simulator Controls</h2>
                <select
                  value={simTarget}
                  onChange={(e) => setSimTarget(e.target.value as "demo" | "demo-2")}
                  className="h-9 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-xs font-semibold"
                >
                  <option value="demo">Match 1 (demo)</option>
                  <option value="demo-2">Match 2 (demo-2)</option>
                </select>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <Button onClick={() => simAction("step")} size="sm">
                  <StepForward className="h-4 w-4" /> Step 1 Ball
                </Button>
                <Button onClick={() => simAction("pause")} variant="secondary" size="sm">
                  <Pause className="h-4 w-4" /> Pause
                </Button>
                <Button onClick={() => simAction("resume")} variant="secondary" size="sm">
                  <Play className="h-4 w-4" /> Resume
                </Button>
                <Button onClick={() => simAction("reset")} variant="danger" size="sm">
                  <RotateCcw className="h-4 w-4" /> Reset Match
                </Button>
              </div>
              {overview?.simulatorState && (
                <p className="text-xs text-[var(--text-muted)]">
                  Seq: <strong>{overview.simulatorState.sequenceNo}</strong> • Innings{" "}
                  <strong>{overview.simulatorState.currentInnings}</strong> • Over{" "}
                  <strong>{overview.simulatorState.currentOver}</strong> • State:{" "}
                  <Badge variant={overview.simulatorState.isPaused ? "warning" : "success"}>
                    {overview.simulatorState.isPaused ? "PAUSED" : "RUNNING"}
                  </Badge>
                </p>
              )}
            </Card>

            {overviewQuery.isLoading ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-24" />)}
              </div>
            ) : (
              overview && (
                <>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <StatTile label="Users" value={overview.counts.users} accent="lime" />
                    <StatTile label="Matches" value={overview.counts.matches} accent="emerald" />
                    <StatTile label="Deliveries" value={overview.counts.deliveries.toLocaleString()} accent="info" />
                    <StatTile label="Predictions" value={overview.counts.predictions} accent="amber" />
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <Card className="p-5 space-y-2 text-sm">
                      <h3 className="font-bold">Realtime &amp; AI Health</h3>
                      <p className="text-[var(--text-muted)]">
                        Redis: <strong className="text-[var(--accent-emerald)]">{overview.health.redis}</strong>
                      </p>
                      <p className="text-[var(--text-muted)]">
                        Active WebSockets: <strong className="text-[var(--text)]">{overview.health.websocket.totalConnections}</strong>
                      </p>
                      <p className="text-[var(--text-muted)]">
                        Gemini Key: <strong>{overview.health.ai.geminiConfigured ? "Configured" : "Fallback"}</strong> • Groq:{" "}
                        <strong>{overview.health.ai.groqConfigured ? "Configured" : "Fallback"}</strong>
                      </p>
                    </Card>

                    <Card className="p-5 space-y-2 text-sm">
                      <h3 className="font-bold">External Cricket Providers</h3>
                      {overview.providers.map((p) => (
                        <div key={p.name} className="flex items-center justify-between text-xs">
                          <span className="font-semibold uppercase">{p.name}</span>
                          <Badge variant={p.configured ? "success" : "default"}>{p.status}</Badge>
                        </div>
                      ))}
                    </Card>
                  </div>
                </>
              )
            )}
          </div>
        )}

        {tab === "users" && (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-left text-xs text-[var(--text-muted)]">
                    <th className="p-4">User</th>
                    <th className="p-4">Email</th>
                    <th className="p-4">Reputation</th>
                    <th className="p-4">Role</th>
                  </tr>
                </thead>
                <tbody>
                  {(usersQuery.data?.users ?? []).map((u) => (
                    <tr key={u.id} className="border-b border-[var(--border)]/50">
                      <td className="p-4 font-semibold">{u.displayName} (@{u.username})</td>
                      <td className="p-4 text-[var(--text-muted)]">{u.email}</td>
                      <td className="p-4 tabular-nums">{u.reputation}</td>
                      <td className="p-4">
                        <select
                          value={u.role}
                          onChange={(e) => updateUserRole(u.id, e.target.value as "FAN" | "MODERATOR" | "ADMIN")}
                          className="h-8 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 text-xs font-semibold"
                        >
                          <option value="FAN">FAN</option>
                          <option value="MODERATOR">MODERATOR</option>
                          <option value="ADMIN">ADMIN</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {tab === "reports" && (
          <div className="space-y-3">
            {(reportsQuery.data?.reports ?? []).length === 0 ? (
              <EmptyState title="No moderation reports" description="Community chat is clean." />
            ) : (
              (reportsQuery.data?.reports ?? []).map((r) => (
                <Card key={r.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold">"{r.message.content}"</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      By @{r.message.user.username} • Reported by @{r.reporter.username}: {r.reason}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={r.status === "OPEN" ? "warning" : "default"}>{r.status}</Badge>
                    {r.status === "OPEN" && (
                      <>
                        <Button size="sm" variant="danger" onClick={() => resolveReport(r.id, "RESOLVED", true)}>
                          Hide Message
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => resolveReport(r.id, "DISMISSED", false)}>
                          Dismiss
                        </Button>
                      </>
                    )}
                  </div>
                </Card>
              ))
            )}
          </div>
        )}

        {tab === "audit" && (
          <Card className="p-5 space-y-3">
            <h2 className="text-lg font-bold">Recent Audit Logs</h2>
            <div className="space-y-2">
              {(overview?.recentAudit ?? []).map((a) => (
                <div key={a.id} className="flex items-center justify-between border-b border-[var(--border)]/50 pb-2 text-xs">
                  <span className="font-semibold text-[var(--accent)]">{a.action}</span>
                  <span className="text-[var(--text-muted)]">
                    {a.entityType} {a.entityId ?? ""} • {new Date(a.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </Card>
        )}
      </main>
      <Footer />
    </div>
  );
}
