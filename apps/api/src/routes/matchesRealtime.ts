import { Router } from "express";
import { z } from "zod";
import { prisma } from "@krikbuzz/db";
import { authenticate, optionalAuth, requireRole, type AuthenticatedRequest } from "../middleware/auth.js";
import { AppError } from "../middleware/errorHandler.js";
import { getRedisClient } from "../config/redis.js";
import { askMatchGrounded, moderateChatContent } from "../services/aiService.js";
import { publishMatchEvent } from "../services/eventBus.js";
import { resetDemoMatch, simulateSingleBall } from "../services/demoSimulator.js";

const router = Router();

// In-memory rate limit fallback for chat: 5 messages per 10 seconds per user
const chatRateWindow = new Map<string, number[]>();

async function checkChatRateLimit(userId: string): Promise<boolean> {
  const redis = getRedisClient();
  const key = `ratelimit:chat:${userId}`;
  if (redis) {
    try {
      const count = await redis.incr(key);
      if (count === 1) await redis.expire(key, 10);
      return count <= 5;
    } catch {
      // fallback to memory
    }
  }
  const now = Date.now();
  const recent = (chatRateWindow.get(userId) ?? []).filter((t) => now - t < 10_000);
  if (recent.length >= 5) {
    chatRateWindow.set(userId, recent);
    return false;
  }
  recent.push(now);
  chatRateWindow.set(userId, recent);
  return true;
}

// GET /api/matches/:id/balls?since=<seq>
router.get("/matches/:id/balls", async (req, res, next) => {
  try {
    const matchId = String(req.params.id);
    const sinceRaw = Number(req.query.since ?? "0");
    const since = Number.isFinite(sinceRaw) && sinceRaw >= 0 ? Math.floor(sinceRaw) : 0;

    const deliveries = await prisma.delivery.findMany({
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
        aiCommentary: { select: { text: true, provider: true } },
      },
    });

    const balls = deliveries.map((d) => ({
      id: d.id,
      seq: d.matchSeq ?? d.sequenceNo,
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
      isDot: d.isDot,
      isWicket: d.isWicket,
      commentary: d.aiCommentary?.text ?? null,
    }));

    res.json({ balls });
  } catch (err) {
    next(err);
  }
});

// POST /api/matches/:id/predictions
const predictionSchema = z.object({
  innings: z.coerce.number().int().min(1).max(4),
  over: z.coerce.number().int().min(0).max(99),
  bucket: z.enum(["0-5", "6-10", "11+"]),
});

router.post("/matches/:id/predictions", authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const input = predictionSchema.parse(req.body);
    const matchId = String(req.params.id);
    const userId = req.user!.sub;

    const [match, sim] = await Promise.all([
      prisma.match.findUnique({ where: { id: matchId } }),
      prisma.simulatorState.findUnique({ where: { matchId } }),
    ]);
    if (!match) {
      throw new AppError(404, "MATCH_NOT_FOUND", "Match not found");
    }
    if (match.status === "COMPLETED") {
      throw new AppError(400, "MATCH_COMPLETED", "Predictions are closed for completed matches");
    }

    // Lock prediction if the over has already started or completed
    if (sim) {
      if (input.innings < sim.currentInnings) {
        throw new AppError(400, "OVER_LOCKED", "This innings has already finished");
      }
      if (input.innings === sim.currentInnings && input.over <= sim.currentOver && sim.sequenceNo > 0) {
        throw new AppError(400, "OVER_LOCKED", "Predictions lock once the over has started");
      }
    }

    const existing = await prisma.prediction.findUnique({
      where: {
        userId_matchId_innings_over: {
          userId,
          matchId,
          innings: input.innings,
          over: input.over,
        },
      },
    });
    if (existing) {
      throw new AppError(409, "DUPLICATE_PREDICTION", "You already predicted this innings and over");
    }

    const prediction = await prisma.prediction.create({
      data: {
        userId,
        matchId,
        innings: input.innings,
        over: input.over,
        bucket: input.bucket,
      },
    });

    await prisma.analyticsEvent.create({
      data: { userId, eventName: "prediction_created", entityId: matchId },
    });

    res.status(201).json({ prediction });
  } catch (err) {
    next(err);
  }
});

router.get("/matches/:id/predictions", optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const matchId = String(req.params.id);
    const [results, myPredictions] = await Promise.all([
      prisma.predictionResult.findMany({
        where: { matchId },
        orderBy: [{ innings: "asc" }, { over: "asc" }],
      }),
      req.user
        ? prisma.prediction.findMany({
            where: { matchId, userId: req.user.sub },
            orderBy: [{ innings: "asc" }, { over: "asc" }],
          })
        : Promise.resolve([]),
    ]);
    res.json({ results, myPredictions });
  } catch (err) {
    next(err);
  }
});

// GET /api/matches/:id/leaderboard
router.get("/matches/:id/leaderboard", optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const matchId = String(req.params.id);
    const predictions = await prisma.prediction.findMany({
      where: { matchId },
      include: {
        user: { select: { id: true, username: true, displayName: true, reputation: true } },
      },
    });

    const boardMap = new Map<
      string,
      {
        userId: string;
        username: string;
        displayName: string;
        points: number;
        totalPredictions: number;
        correctPredictions: number;
        accuracy: number;
      }
    >();

    for (const p of predictions) {
      const cur = boardMap.get(p.userId) ?? {
        userId: p.userId,
        username: p.user.username,
        displayName: p.user.displayName,
        points: 0,
        totalPredictions: 0,
        correctPredictions: 0,
        accuracy: 0,
      };
      cur.totalPredictions += 1;
      cur.points += p.pointsAwarded ?? 0;
      if (p.isExact) cur.correctPredictions += 1;
      cur.accuracy =
        cur.totalPredictions > 0
          ? Number(((cur.correctPredictions / cur.totalPredictions) * 100).toFixed(1))
          : 0;
      boardMap.set(p.userId, cur);
    }

    const leaderboard = Array.from(boardMap.values())
      .sort((a, b) => b.points - a.points || b.correctPredictions - a.correctPredictions)
      .map((entry, idx) => ({ rank: idx + 1, ...entry }));

    res.json({ matchId, leaderboard });
  } catch (err) {
    next(err);
  }
});

// GET /api/leaderboard/global
router.get("/leaderboard/global", async (_req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      orderBy: { reputation: "desc" },
      take: 50,
      select: {
        id: true,
        username: true,
        displayName: true,
        reputation: true,
        _count: { select: { predictions: true } },
      },
    });
    res.json({
      leaderboard: users.map((u, idx) => ({
        rank: idx + 1,
        userId: u.id,
        username: u.username,
        displayName: u.displayName,
        points: u.reputation,
        totalPredictions: u._count.predictions,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// GET & POST /api/matches/:id/chat
router.get("/matches/:id/chat", async (req, res, next) => {
  try {
    const matchId = String(req.params.id);
    const messages = await prisma.chatMessage.findMany({
      where: { matchId, isBlocked: false },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        user: { select: { id: true, username: true, displayName: true, role: true } },
      },
    });
    res.json({ messages: messages.reverse() });
  } catch (err) {
    next(err);
  }
});

const chatSchema = z.object({
  content: z.string().trim().min(1).max(500),
});

router.post("/matches/:id/chat", authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.sub;
    const matchId = String(req.params.id);
    const { content } = chatSchema.parse(req.body);

    const allowedRate = await checkChatRateLimit(userId);
    if (!allowedRate) {
      throw new AppError(429, "RATE_LIMITED", "Maximum 5 chat messages per 10 seconds");
    }

    const mod = await moderateChatContent(content);
    if (!mod.allowed) {
      await prisma.chatMessage.create({
        data: {
          matchId,
          userId,
          content,
          isModerated: true,
          isBlocked: true,
          blockReason: mod.reason ?? "Blocked by moderation",
        },
      });
      res.status(422).json({
        error: {
          code: "MODERATION_BLOCKED",
          message: mod.reason ?? "Message blocked by moderation",
        },
      });
      return;
    }

    const message = await prisma.chatMessage.create({
      data: {
        matchId,
        userId,
        content,
        isModerated: true,
        isBlocked: false,
      },
      include: {
        user: { select: { id: true, username: true, displayName: true, role: true } },
      },
    });

    await prisma.analyticsEvent.create({
      data: { userId, eventName: "chat_message", entityId: matchId },
    });

    await publishMatchEvent({
      type: "chat",
      matchId,
      data: {
        id: message.id,
        content: message.content,
        user: message.user,
        reactions: message.reactions,
        createdAt: message.createdAt.toISOString(),
      },
    });

    res.status(201).json({ message });
  } catch (err) {
    next(err);
  }
});

router.post("/matches/:id/chat/:msgId/report", authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const { reason } = z.object({ reason: z.string().min(3).max(200) }).parse(req.body);
    const report = await prisma.moderationReport.create({
      data: {
        messageId: String(req.params.msgId),
        reporterId: req.user!.sub,
        reason,
      },
    });
    res.status(201).json({ report });
  } catch (err) {
    next(err);
  }
});

// POST /api/matches/:id/ask
const askSchema = z.object({
  question: z.string().trim().min(2).max(400),
});

router.post("/matches/:id/ask", optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const { question } = askSchema.parse(req.body);
    const result = await askMatchGrounded(String(req.params.id), question, req.user?.sub);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// POST /api/matches/:id/simulate (Admin-only)
const simulateSchema = z.object({
  action: z.enum(["step", "pause", "resume", "reset", "deterministic"]).default("step"),
  deterministic: z.boolean().optional(),
});

router.post(
  "/matches/:id/simulate",
  authenticate,
  requireRole("ADMIN"),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const matchId = String(req.params.id);
      const input = simulateSchema.parse(req.body ?? {});

      await prisma.auditLog.create({
        data: {
          userId: req.user!.sub,
          action: `SIMULATOR_${input.action.toUpperCase()}`,
          entityType: "Match",
          entityId: matchId,
          metadata: input as object,
        },
      });

      if (input.action === "pause") {
        await prisma.simulatorState.updateMany({
          where: { matchId },
          data: { isPaused: true },
        });
        res.json({ ok: true, action: "pause" });
        return;
      }

      if (input.action === "resume") {
        await prisma.simulatorState.updateMany({
          where: { matchId },
          data: { isPaused: false, isRunning: true },
        });
        res.json({ ok: true, action: "resume" });
        return;
      }

      if (input.action === "deterministic") {
        await prisma.simulatorState.updateMany({
          where: { matchId },
          data: { isDeterministic: input.deterministic ?? true },
        });
        res.json({ ok: true, action: "deterministic", deterministic: input.deterministic ?? true });
        return;
      }

      if (input.action === "reset") {
        await resetDemoMatch();
        res.json({ ok: true, action: "reset" });
        return;
      }

      const ball = await simulateSingleBall(matchId);
      res.json({ ok: true, action: "step", ball });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
