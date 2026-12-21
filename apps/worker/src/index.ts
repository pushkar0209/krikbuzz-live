import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { prisma } from "@krikbuzz/db";
import { Redis } from "ioredis";
import pino from "pino";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });

const logger = pino({ name: "krikbuzz-worker" });

async function runWorker() {
  logger.info("Krikbuzz Live Background Worker starting...");

  // Verify database connectivity
  await prisma.$queryRaw`SELECT 1`;
  logger.info("Database connected");

  // Optional Redis Pub/Sub publisher
  let redis: Redis | null = null;
  if (process.env.REDIS_URL) {
    try {
      redis = new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: 1, lazyConnect: true });
      await redis.connect();
      await redis.ping();
      logger.info("Redis connected for worker");
    } catch {
      redis = null;
      logger.warn("Redis unavailable for worker; continuing with DB-backed state");
    }
  }

  // Heartbeat loop: monitors simulator state and external provider sync schedules
  const intervalMs = Number(process.env.WORKER_POLL_MS || 5000);
  setInterval(async () => {
    try {
      const sim = await prisma.simulatorState.findUnique({ where: { matchId: "demo" } });
      if (sim && sim.isRunning && !sim.isPaused) {
        const staleMs = sim.lastBallAt ? Date.now() - sim.lastBallAt.getTime() : Infinity;
        if (staleMs > sim.intervalMs * 3 && process.env.API_INTERNAL_URL && process.env.WORKER_ADMIN_TOKEN) {
          await fetch(`${process.env.API_INTERNAL_URL}/api/matches/demo/simulate`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${process.env.WORKER_ADMIN_TOKEN}`,
            },
            body: JSON.stringify({ action: "step" }),
          }).catch(() => {});
        }
      }
    } catch (err) {
      logger.warn({ err }, "Worker heartbeat check failed");
    }
  }, intervalMs);

  logger.info("Krikbuzz Live Background Worker ready");
}

runWorker().catch((err) => {
  logger.fatal({ err }, "Worker failed to start");
  process.exit(1);
});
