/**
 * Krikbuzz Live — 50-Client WebSocket Load & Replay Verification Test
 * Measures real p50, p95, p99 broadcast latency, message loss, and replay completeness.
 */
import WebSocket from "ws";

const API_URL = process.env.API_URL || "http://127.0.0.1:4000";
const WS_URL = process.env.WS_URL || "ws://127.0.0.1:4000/ws";
const CLIENT_COUNT = 50;
const BALLS_TO_BROADCAST = 5;

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

async function main() {
  // Login as admin to trigger deterministic ball steps
  const loginRes = await fetch(`${API_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: process.env.ADMIN_EMAIL || "admin@krikbuzz.live",
      password: process.env.ADMIN_PASSWORD || "AdminPassword123!",
    }),
  });
  if (!loginRes.ok) {
    throw new Error(`Admin login failed: ${loginRes.status}`);
  }
  const { token } = (await loginRes.json()) as { token: string };

  // Fetch current latest seq
  const ballsRes = await fetch(`${API_URL}/api/matches/demo/balls?since=0`);
  const { balls } = (await ballsRes.json()) as { balls: Array<{ seq: number }> };
  const startSeq = balls.length > 0 ? balls[balls.length - 1].seq : 0;

  // Connect 50 WebSocket clients with since=startSeq
  const clients: WebSocket[] = [];
  const receivedPerClient = Array.from({ length: CLIENT_COUNT }, () => new Map<number, number>());

  await Promise.all(
    Array.from({ length: CLIENT_COUNT }, (_, i) => {
      return new Promise<void>((resolve, reject) => {
        const ws = new WebSocket(`${WS_URL}?matchId=demo&since=${startSeq}`);
        clients.push(ws);
        ws.on("message", (raw) => {
          const msg = JSON.parse(raw.toString()) as { type: string; seq?: number };
          if (msg.type === "CONNECTED") resolve();
          if (msg.type === "ball" && typeof msg.seq === "number") {
            receivedPerClient[i].set(msg.seq, Date.now());
          }
        });
        ws.on("error", reject);
      });
    })
  );

  // Trigger BALLS_TO_BROADCAST balls and record send timestamps
  const sentTimestamps = new Map<number, number>();
  for (let b = 0; b < BALLS_TO_BROADCAST; b++) {
    const t0 = Date.now();
    const stepRes = await fetch(`${API_URL}/api/matches/demo/simulate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action: "step" }),
    });
    const stepJson = (await stepRes.json()) as { ball?: { seq: number } };
    if (stepJson.ball?.seq) {
      sentTimestamps.set(stepJson.ball.seq, t0);
    }
    await new Promise((r) => setTimeout(r, 150));
  }

  // Wait briefly for all frames to arrive
  await new Promise((r) => setTimeout(r, 500));

  // Compute latencies & loss
  const latencies: number[] = [];
  let totalExpected = CLIENT_COUNT * sentTimestamps.size;
  let totalReceived = 0;

  for (let i = 0; i < CLIENT_COUNT; i++) {
    for (const [seq, sentAt] of sentTimestamps.entries()) {
      const recvAt = receivedPerClient[i].get(seq);
      if (recvAt !== undefined) {
        totalReceived += 1;
        latencies.push(Math.max(0, recvAt - sentAt));
      }
    }
  }

  // Test reconnect + replay completeness on 1 client
  const reconnectWs = new WebSocket(`${WS_URL}?matchId=demo&since=${startSeq}`);
  const replayedSeqs = new Set<number>();
  await new Promise<void>((resolve, reject) => {
    reconnectWs.on("message", (raw) => {
      const msg = JSON.parse(raw.toString()) as { type: string; seq?: number };
      if (msg.type === "ball" && typeof msg.seq === "number") replayedSeqs.add(msg.seq);
      if (msg.type === "CONNECTED") resolve();
    });
    reconnectWs.on("error", reject);
  });
  reconnectWs.close();

  for (const c of clients) c.close();

  latencies.sort((a, b) => a - b);
  const report = {
    clients: CLIENT_COUNT,
    ballsBroadcast: sentTimestamps.size,
    totalExpectedDeliveries: totalExpected,
    totalReceivedDeliveries: totalReceived,
    messageLossPct: Number((((totalExpected - totalReceived) / Math.max(1, totalExpected)) * 100).toFixed(2)),
    p50LatencyMs: percentile(latencies, 50),
    p95LatencyMs: percentile(latencies, 95),
    p99LatencyMs: percentile(latencies, 99),
    replayCompleteness: Array.from(sentTimestamps.keys()).every((s) => replayedSeqs.has(s)),
  };

  console.log(JSON.stringify(report, null, 2));
  if (report.messageLossPct > 0 || !report.replayCompleteness) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
