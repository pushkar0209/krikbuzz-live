import { Router } from "express";
import { z } from "zod";
import { prisma } from "@krikbuzz/db";
import { calculateWinProbability } from "@krikbuzz/cricket-engine";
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

// POST /api/matches/:id/chat/:msgId/react
router.post("/matches/:id/chat/:msgId/react", authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const { emoji } = z.object({ emoji: z.enum(["🔥", "👏", "🏏", "🤯"]) }).parse(req.body);
    const msgId = String(req.params.msgId);
    const msg = await prisma.chatMessage.findUnique({ where: { id: msgId } });
    if (!msg) throw new AppError(404, "MESSAGE_NOT_FOUND", "Chat message not found");

    const current = (msg.reactions as Record<string, number> | null) ?? {};
    const updatedReactions = { ...current, [emoji]: (current[emoji] ?? 0) + 1 };
    const updated = await prisma.chatMessage.update({
      where: { id: msgId },
      data: { reactions: updatedReactions },
    });

    res.json({ reactions: updated.reactions });
  } catch (err) {
    next(err);
  }
});

// GET & POST /api/matches/:id/winner-prediction
router.get("/matches/:id/winner-prediction", optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const matchId = String(req.params.id);
    const [match, votes, myVote] = await Promise.all([
      prisma.match.findUnique({
        where: { id: matchId },
        select: { teamAId: true, teamBId: true, teamA: { select: { shortName: true } }, teamB: { select: { shortName: true } } },
      }),
      prisma.matchWinnerPrediction.groupBy({
        by: ["predictedTeamId"],
        where: { matchId },
        _count: { id: true },
      }),
      req.user
        ? prisma.matchWinnerPrediction.findUnique({
            where: { userId_matchId: { userId: req.user.sub, matchId } },
          })
        : Promise.resolve(null),
    ]);
    if (!match) throw new AppError(404, "MATCH_NOT_FOUND", "Match not found");

    const countA = votes.find((v) => v.predictedTeamId === match.teamAId)?._count.id ?? 0;
    const countB = votes.find((v) => v.predictedTeamId === match.teamBId)?._count.id ?? 0;
    const total = countA + countB;
    res.json({
      totalVotes: total,
      teamA: { id: match.teamAId, shortName: match.teamA.shortName, votes: countA, pct: total > 0 ? Math.round((countA / total) * 100) : 50 },
      teamB: { id: match.teamBId, shortName: match.teamB.shortName, votes: countB, pct: total > 0 ? Math.round((countB / total) * 100) : 50 },
      myVoteTeamId: myVote?.predictedTeamId ?? null,
    });
  } catch (err) {
    next(err);
  }
});

router.post("/matches/:id/winner-prediction", authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const matchId = String(req.params.id);
    const { teamId } = z.object({ teamId: z.string().min(1) }).parse(req.body);
    const vote = await prisma.matchWinnerPrediction.upsert({
      where: { userId_matchId: { userId: req.user!.sub, matchId } },
      update: { predictedTeamId: teamId },
      create: { userId: req.user!.sub, matchId, predictedTeamId: teamId },
    });
    res.status(201).json({ vote });
  } catch (err) {
    next(err);
  }
});

// GET /api/matches/:id/analytics (Win Probability, Worm Chart, Boundaries, Head-to-Head)
router.get("/matches/:id/analytics", async (req, res, next) => {
  try {
    const matchId = String(req.params.id);
    const match = await prisma.match.findUnique({
      where: { id: matchId },
      include: {
        teamA: { select: { id: true, name: true, shortName: true } },
        teamB: { select: { id: true, name: true, shortName: true } },
        innings: {
          orderBy: { inningsNumber: "asc" },
          include: {
            deliveries: {
              orderBy: { sequenceNo: "asc" },
              select: { overNumber: true, totalRuns: true, isFour: true, isSix: true, isDot: true, wides: true, noballs: true },
            },
          },
        },
      },
    });
    if (!match) throw new AppError(404, "MATCH_NOT_FOUND", "Match not found");

    const latestInn = match.innings[match.innings.length - 1];
    let winProbability = { teamAPct: 50, teamBPct: 50, projectedScore: null as number | null, parScore: null as number | null };
    if (latestInn) {
      if (match.status === "COMPLETED" && match.winnerTeamId) {
        winProbability = {
          teamAPct: match.winnerTeamId === match.teamAId ? 100 : 0,
          teamBPct: match.winnerTeamId === match.teamBId ? 100 : 0,
          projectedScore: null,
          parScore: null,
        };
      } else {
        const legalBalls = latestInn.deliveries.filter((d) => d.wides === 0 && d.noballs === 0).length;
        winProbability = calculateWinProbability({
          inningsNumber: latestInn.inningsNumber,
          totalRuns: latestInn.totalRuns,
          totalWickets: latestInn.totalWickets,
          legalBalls,
          oversLimit: match.oversLimit,
          ballsPerOver: match.ballsPerOver,
          targetRuns: latestInn.targetRuns,
        });
      }
    }

    // Worm chart & boundary summary per innings
    const wormMap = new Map<number, { over: string; inn1?: number; inn2?: number }>();
    const boundarySummary = match.innings.map((inn) => {
      let fours = 0;
      let sixes = 0;
      let dots = 0;
      let cumRuns = 0;
      const byOver = new Map<number, number>();
      for (const d of inn.deliveries) {
        if (d.isFour) fours += 1;
        if (d.isSix) sixes += 1;
        if (d.isDot) dots += 1;
        byOver.set(d.overNumber, (byOver.get(d.overNumber) ?? 0) + d.totalRuns);
      }
      for (const ov of Array.from(byOver.keys()).sort((a, b) => a - b)) {
        cumRuns += byOver.get(ov)!;
        const point = wormMap.get(ov) ?? { over: `Ov ${ov + 1}` };
        if (inn.inningsNumber === 1) point.inn1 = cumRuns;
        if (inn.inningsNumber === 2) point.inn2 = cumRuns;
        wormMap.set(ov, point);
      }
      return {
        inningsNumber: inn.inningsNumber,
        fours,
        sixes,
        dots,
        totalDeliveries: inn.deliveries.length,
      };
    });

    // Head-to-Head from verified DB matches
    const h2hMatches = await prisma.match.findMany({
      where: {
        status: "COMPLETED",
        OR: [
          { teamAId: match.teamAId, teamBId: match.teamBId },
          { teamAId: match.teamBId, teamBId: match.teamAId },
        ],
      },
      orderBy: { startDate: "desc" },
      take: 10,
      select: { id: true, startDate: true, winnerTeamId: true, outcomeText: true },
    });

    const teamAWins = h2hMatches.filter((m) => m.winnerTeamId === match.teamAId).length;
    const teamBWins = h2hMatches.filter((m) => m.winnerTeamId === match.teamBId).length;

    res.json({
      winProbability,
      worm: Array.from(wormMap.entries()).sort((a, b) => a[0] - b[0]).map(([, v]) => v),
      boundarySummary,
      headToHead: {
        totalPlayed: h2hMatches.length,
        teamA: { ...match.teamA, wins: teamAWins },
        teamB: { ...match.teamB, wins: teamBWins },
        noResultOrTie: h2hMatches.length - teamAWins - teamBWins,
        recent: h2hMatches.slice(0, 5),
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/competitions/:key/standings
router.get("/competitions/:key/standings", async (req, res, next) => {
  try {
    const key = String(req.params.key);
    const comp = await prisma.competition.findUnique({ where: { key } });
    if (!comp) throw new AppError(404, "COMPETITION_NOT_FOUND", "Competition not found");

    const matches = await prisma.match.findMany({
      where: { competitionId: comp.id, status: { in: ["COMPLETED", "NO_RESULT"] } },
      include: {
        teamA: { select: { id: true, name: true, shortName: true } },
        teamB: { select: { id: true, name: true, shortName: true } },
      },
    });

    const table = new Map<
      string,
      { teamId: string; name: string; shortName: string; played: number; won: number; lost: number; nr: number; points: number }
    >();

    const ensureRow = (t: { id: string; name: string; shortName: string }) => {
      let row = table.get(t.id);
      if (!row) {
        row = { teamId: t.id, name: t.name, shortName: t.shortName, played: 0, won: 0, lost: 0, nr: 0, points: 0 };
        table.set(t.id, row);
      }
      return row;
    };

    for (const m of matches) {
      const rA = ensureRow(m.teamA);
      const rB = ensureRow(m.teamB);
      rA.played += 1;
      rB.played += 1;
      if (m.winnerTeamId === m.teamAId) {
        rA.won += 1;
        rA.points += 2;
        rB.lost += 1;
      } else if (m.winnerTeamId === m.teamBId) {
        rB.won += 1;
        rB.points += 2;
        rA.lost += 1;
      } else {
        rA.nr += 1;
        rB.nr += 1;
        rA.points += 1;
        rB.points += 1;
      }
    }

    const standings = Array.from(table.values()).sort((a, b) => b.points - a.points || b.won - a.won);
    res.json({ competition: comp, standings });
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

// GET /api/matches/:id/ai-summary
router.get("/matches/:id/ai-summary", async (req, res, next) => {
  try {
    const matchId = String(req.params.id);
    const result = await askMatchGrounded(matchId, "Give a concise 2-sentence tactical match pulse and key performer summary.");
    res.json({
      matchId,
      summary: result.answer,
      provider: result.provider,
      model: result.model,
      grounded: result.grounded,
    });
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
