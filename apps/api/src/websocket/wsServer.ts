import type http from "node:http";
import { WebSocketServer, WebSocket } from "ws";
import { prisma } from "@krikbuzz/db";
import { logger } from "../config/logger.js";
import { verifyAccessToken } from "../utils/jwt.js";
import { subscribeMatchEvents, type MatchBroadcastEvent } from "../services/eventBus.js";

interface TrackedClient {
  ws: WebSocket;
  matchId: string;
  userId?: string;
  isAlive: boolean;
  connectedAt: number;
}

const clients = new Set<TrackedClient>();
let wssInstance: WebSocketServer | null = null;

export function getWsStats() {
  const rooms: Record<string, number> = {};
  for (const c of clients) {
    rooms[c.matchId] = (rooms[c.matchId] ?? 0) + 1;
  }
  return {
    totalConnections: clients.size,
    rooms,
  };
}

export function attachWebSocketServer(server: http.Server): WebSocketServer {
  const wss = new WebSocketServer({ server, path: "/ws" });
  wssInstance = wss;

  // Heartbeat interval to clean up stale connections
  const heartbeat = setInterval(() => {
    for (const client of clients) {
      if (!client.isAlive) {
        client.ws.terminate();
        clients.delete(client);
        continue;
      }
      client.isAlive = false;
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.ping();
      }
    }
  }, 25000);

  wss.on("close", () => clearInterval(heartbeat));

  wss.on("connection", async (ws, req) => {
    const url = new URL(req.url ?? "/ws", "http://localhost");
    const matchId = url.searchParams.get("matchId") || "demo";
    const sinceRaw = Number(url.searchParams.get("since") ?? "0");
    const since = Number.isFinite(sinceRaw) && sinceRaw >= 0 ? Math.floor(sinceRaw) : 0;
    const token = url.searchParams.get("token");

    let userId: string | undefined;
    if (token) {
      try {
        const payload = verifyAccessToken(token);
        userId = payload.sub;
      } catch {
        // Allow spectator connection even if token expired
      }
    }

    const tracked: TrackedClient = {
      ws,
      matchId,
      userId,
      isAlive: true,
      connectedAt: Date.now(),
    };
    clients.add(tracked);

    ws.on("pong", () => {
      tracked.isAlive = true;
    });

    // Race-safe replay:
    // 1. Subscribe immediately and buffer incoming live events
    let replaying = true;
    const buffer: MatchBroadcastEvent[] = [];
    const sentBallSeqs = new Set<number>();

    const sendJson = (payload: unknown) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(payload));
      }
    };

    const unsubscribe = subscribeMatchEvents(matchId, (event) => {
      if (replaying) {
        buffer.push(event);
        return;
      }
      if (event.type === "ball" && typeof event.seq === "number") {
        if (sentBallSeqs.has(event.seq)) return;
        sentBallSeqs.add(event.seq);
      }
      sendJson(event);
    });

    ws.on("close", () => {
      unsubscribe();
      clients.delete(tracked);
    });

    ws.on("error", (err) => {
      logger.warn({ err, matchId }, "WebSocket client error");
      unsubscribe();
      clients.delete(tracked);
    });

    try {
      // 2. Fetch persisted deliveries after `since`
      const missedDeliveries = await prisma.delivery.findMany({
        where: {
          matchId,
          matchSeq: { gt: since },
        },
        orderBy: { matchSeq: "asc" },
        take: 500,
        include: {
          innings: { select: { inningsNumber: true, totalRuns: true, totalWickets: true, totalOvers: true } },
          batter: { select: { id: true, name: true } },
          bowler: { select: { id: true, name: true } },
          nonStriker: { select: { id: true, name: true } },
          aiCommentary: { select: { text: true } },
        },
      });

      // 3. Send historical events in order
      for (const d of missedDeliveries) {
        const seq = d.matchSeq ?? d.sequenceNo;
        sentBallSeqs.add(seq);
        sendJson({
          type: "ball",
          seq,
          matchId,
          data: {
            id: d.id,
            inningsNumber: d.innings.inningsNumber,
            overNumber: d.overNumber,
            ballInOver: d.ballInOver,
            batter: d.batter.name,
            bowler: d.bowler.name,
            nonStriker: d.nonStriker.name,
            batterRuns: d.batterRuns,
            extrasRuns: d.extrasRuns,
            totalRuns: d.totalRuns,
            wides: d.wides,
            noballs: d.noballs,
            byes: d.byes,
            legbyes: d.legbyes,
            isFour: d.isFour,
            isSix: d.isSix,
            isWicket: d.isWicket,
            commentary: d.aiCommentary?.text ?? null,
          },
        });
      }

      // 4. Flush buffered events, deduplicating by seq
      replaying = false;
      for (const ev of buffer) {
        if (ev.type === "ball" && typeof ev.seq === "number") {
          if (ev.seq <= since || sentBallSeqs.has(ev.seq)) continue;
          sentBallSeqs.add(ev.seq);
        }
        sendJson(ev);
      }
      buffer.length = 0;

      // Send ready ack
      sendJson({
        type: "CONNECTED",
        matchId,
        since,
        replayedCount: sentBallSeqs.size,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      replaying = false;
      logger.error({ err, matchId }, "WebSocket replay failed");
      sendJson({ type: "ERROR", message: "Failed to replay match events" });
    }
  });

  return wss;
}

export function closeWebSocketServer(): void {
  wssInstance?.close();
  wssInstance = null;
}
