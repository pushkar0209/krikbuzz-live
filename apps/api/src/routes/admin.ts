import { Router } from "express";
import { z } from "zod";
import { prisma } from "@krikbuzz/db";
import { authenticate, requireRole, type AuthenticatedRequest } from "../middleware/auth.js";
import { isRedisHealthy } from "../config/redis.js";
import { getWsStats } from "../websocket/wsServer.js";
import { getCricketProviders } from "../integrations/cricketProvider.js";
import { env } from "../config/env.js";

const router = Router();
router.use(authenticate, requireRole("ADMIN"));

router.get("/overview", async (_req, res, next) => {
  try {
    const [
      usersCount,
      matchesCount,
      deliveriesCount,
      predictionsCount,
      chatCount,
      aiCount,
      openReportsCount,
      simulatorState,
      recentAudit,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.match.count(),
      prisma.delivery.count(),
      prisma.prediction.count(),
      prisma.chatMessage.count(),
      prisma.aIInteraction.count(),
      prisma.moderationReport.count({ where: { status: "OPEN" } }),
      prisma.simulatorState.findUnique({ where: { matchId: "demo" } }),
      prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
    ]);

    const providers = await Promise.all(
      getCricketProviders().map(async (p) => ({ name: p.name, ...(await p.getHealth()) }))
    );

    res.json({
      counts: {
        users: usersCount,
        matches: matchesCount,
        deliveries: deliveriesCount,
        predictions: predictionsCount,
        chatMessages: chatCount,
        aiInteractions: aiCount,
        openReports: openReportsCount,
      },
      health: {
        redis: isRedisHealthy() ? "connected" : "in-memory-fallback",
        websocket: getWsStats(),
        ai: {
          geminiConfigured: Boolean(env.GEMINI_API_KEY),
          groqConfigured: Boolean(env.GROQ_API_KEY),
        },
      },
      simulatorState,
      providers,
      recentAudit,
    });
  } catch (err) {
    next(err);
  }
});

router.get("/users", async (_req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        email: true,
        username: true,
        displayName: true,
        role: true,
        reputation: true,
        isActive: true,
        createdAt: true,
      },
    });
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

router.patch("/users/:id/role", async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = String(req.params.id);
    const { role } = z.object({ role: z.enum(["FAN", "MODERATOR", "ADMIN"]) }).parse(req.body);
    const updated = await prisma.user.update({
      where: { id },
      data: { role },
      select: { id: true, email: true, role: true },
    });
    await prisma.auditLog.create({
      data: {
        userId: req.user!.sub,
        action: "USER_ROLE_UPDATED",
        entityType: "User",
        entityId: id,
        metadata: { role },
      },
    });
    res.json({ user: updated });
  } catch (err) {
    next(err);
  }
});

router.get("/reports", async (_req, res, next) => {
  try {
    const reports = await prisma.moderationReport.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        message: { include: { user: { select: { username: true, displayName: true } } } },
        reporter: { select: { username: true } },
      },
    });
    res.json({ reports });
  } catch (err) {
    next(err);
  }
});

router.patch("/reports/:id", async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = String(req.params.id);
    const { status, hideMessage } = z
      .object({ status: z.enum(["RESOLVED", "DISMISSED"]), hideMessage: z.boolean().optional() })
      .parse(req.body);
    const report = await prisma.moderationReport.update({
      where: { id },
      data: { status },
    });
    if (hideMessage) {
      await prisma.chatMessage.update({
        where: { id: report.messageId },
        data: { isBlocked: true, blockReason: "Hidden by admin moderation" },
      });
    }
    res.json({ report });
  } catch (err) {
    next(err);
  }
});

router.get("/analytics", async (_req, res, next) => {
  try {
    const events = await prisma.analyticsEvent.groupBy({
      by: ["eventName"],
      _count: { id: true },
      orderBy: { _count: { id: "desc" } },
    });
    res.json({ events });
  } catch (err) {
    next(err);
  }
});

export default router;
