import os from "os";
import { Router } from "express";
import { prisma } from "@krikbuzz/db";
import { isRedisHealthy } from "../config/redis.js";
import { getWsStats } from "../websocket/wsServer.js";
import { env } from "../config/env.js";

const router = Router();

router.get("/telemetry", async (_req, res) => {
  const dbStart = Date.now();
  let dbConnected = false;
  let dbLatencyMs = 0;

  try {
    await prisma.$queryRaw`SELECT 1`;
    dbConnected = true;
    dbLatencyMs = Date.now() - dbStart;
  } catch {
    dbConnected = false;
    dbLatencyMs = Date.now() - dbStart;
  }

  const mem = process.memoryUsage();
  const ws = getWsStats();

  res.json({
    environment: env.NODE_ENV,
    runtime: {
      nodeVersion: process.version,
      platform: `${os.platform()} (${os.arch()})`,
      uptimeSec: Math.round(process.uptime()),
      memoryRssMb: Math.round(mem.rss / 1024 / 1024),
      heapUsedMb: Math.round(mem.heapUsed / 1024 / 1024),
      heapTotalMb: Math.round(mem.heapTotal / 1024 / 1024),
    },
    services: [
      {
        name: "Vercel Edge Frontend",
        role: "Next.js 15 App Router SSR + PWA",
        status: "OPERATIONAL",
        region: "Global Edge CDN",
      },
      {
        name: "Render Container API",
        role: "Express + TypeScript + WebSocket Hub",
        status: "OPERATIONAL",
        region: "Render Cloud",
      },
      {
        name: "Neon Serverless PostgreSQL",
        role: "Primary Relational & Ball-by-Ball Store",
        status: dbConnected ? "CONNECTED" : "DEGRADED",
        latencyMs: dbLatencyMs,
      },
      {
        name: "Upstash Redis Pub/Sub",
        role: "Realtime Fan-Out & Rate Limiting",
        status: isRedisHealthy() ? "CONNECTED" : "IN_MEMORY_FALLBACK",
      },
      {
        name: "Google Gemini 2.5 Flash",
        role: "Grounded AI Copilot & Commentary",
        status: env.GEMINI_API_KEY ? "CONFIGURED" : "FALLBACK_MODE",
      },
    ],
    websocket: ws,
    cicd: {
      pipeline: "GitHub Actions (Typecheck + Vitest + Next.js Build + Docker)",
      keepAliveCron: "24/7 Active (5-min heartbeat)",
    },
    timestamp: new Date().toISOString(),
  });
});

export default router;
