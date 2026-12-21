import { Router } from "express";
import { z } from "zod";
import { prisma } from "@krikbuzz/db";
import { authenticate, type AuthenticatedRequest } from "../middleware/auth.js";

const router = Router();
router.use(authenticate);

router.get("/", async (req: AuthenticatedRequest, res, next) => {
  try {
    const notifications = await prisma.notification.findMany({
      where: { userId: req.user!.sub },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    res.json({ notifications });
  } catch (err) {
    next(err);
  }
});

router.patch("/:id/read", async (req: AuthenticatedRequest, res, next) => {
  try {
    await prisma.notification.updateMany({
      where: { id: String(req.params.id), userId: req.user!.sub },
      data: { isRead: true },
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post("/subscribe", async (req: AuthenticatedRequest, res, next) => {
  try {
    const input = z
      .object({
        endpoint: z.string().url(),
        keys: z.object({ p256dh: z.string().min(1), auth: z.string().min(1) }),
      })
      .parse(req.body);

    const sub = await prisma.pushSubscription.upsert({
      where: { endpoint: input.endpoint },
      update: { userId: req.user!.sub, p256dh: input.keys.p256dh, auth: input.keys.auth },
      create: {
        userId: req.user!.sub,
        endpoint: input.endpoint,
        p256dh: input.keys.p256dh,
        auth: input.keys.auth,
      },
    });
    res.status(201).json({ subscription: sub });
  } catch (err) {
    next(err);
  }
});

export default router;
