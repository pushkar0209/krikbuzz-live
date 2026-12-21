import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@krikbuzz/db";
import { AppError } from "../middleware/errorHandler.js";
import { authenticate, type AuthenticatedRequest } from "../middleware/auth.js";
import {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "../utils/jwt.js";

const router = Router();

const registerSchema = z.object({
  email: z.string().email().toLowerCase().trim(),
  username: z
    .string()
    .min(3)
    .max(24)
    .regex(/^[a-zA-Z0-9_]+$/, "Username must be alphanumeric or underscore")
    .toLowerCase()
    .trim(),
  password: z.string().min(8).max(128),
  displayName: z.string().min(2).max(50).trim(),
});

const signupSchema = z.object({
  email: z.string().email().toLowerCase().trim(),
  password: z.string().min(8).max(128),
  name: z.string().min(2).max(50).trim(),
});

const loginSchema = z.object({
  email: z.string().email().toLowerCase().trim().optional(),
  emailOrUsername: z.string().min(1).trim().optional(),
  password: z.string().min(1),
}).refine((d) => Boolean(d.email || d.emailOrUsername), {
  message: "email or emailOrUsername is required",
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1),
});

async function issueSessionTokens(user: {
  id: string;
  email: string;
  username: string;
  role: string;
}) {
  const accessToken = signAccessToken({
    sub: user.id,
    email: user.email,
    username: user.username,
    role: user.role,
  });
  const refreshToken = signRefreshToken(user.id);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      expiresAt,
    },
  });

  return { accessToken, refreshToken };
}

router.post("/register", async (req, res, next) => {
  try {
    const input = registerSchema.parse(req.body);

    const existing = await prisma.user.findFirst({
      where: {
        OR: [{ email: input.email }, { username: input.username }],
      },
    });

    if (existing) {
      throw new AppError(
        409,
        "USER_EXISTS",
        existing.email === input.email
          ? "An account with this email already exists"
          : "This username is already taken"
      );
    }

    const passwordHash = await bcrypt.hash(input.password, 12);

    const user = await prisma.user.create({
      data: {
        email: input.email,
        username: input.username,
        displayName: input.displayName,
        passwordHash,
        preferences: {
          create: {},
        },
      },
      select: {
        id: true,
        email: true,
        username: true,
        displayName: true,
        role: true,
        reputation: true,
        createdAt: true,
      },
    });

    await prisma.analyticsEvent.create({
      data: {
        userId: user.id,
        eventName: "registration",
      },
    });

    const tokens = await issueSessionTokens(user);
    res.status(201).json({ token: tokens.accessToken, user, ...tokens });
  } catch (err) {
    next(err);
  }
});

router.post("/signup", async (req, res, next) => {
  try {
    const input = signupSchema.parse(req.body);
    const existing = await prisma.user.findUnique({ where: { email: input.email } });
    if (existing) {
      throw new AppError(409, "USER_EXISTS", "An account with this email already exists");
    }

    const baseUsername = input.email.split("@")[0].replace(/[^a-zA-Z0-9_]/g, "_").slice(0, 18) || "fan";
    const username = `${baseUsername}_${Math.random().toString(36).slice(2, 6)}`.toLowerCase();
    const passwordHash = await bcrypt.hash(input.password, 12);

    const user = await prisma.user.create({
      data: {
        email: input.email,
        username,
        displayName: input.name,
        role: "FAN", // Public registration never permits admin assignment
        passwordHash,
        preferences: { create: {} },
      },
      select: {
        id: true,
        email: true,
        username: true,
        displayName: true,
        role: true,
        reputation: true,
        createdAt: true,
      },
    });

    await prisma.analyticsEvent.create({
      data: { userId: user.id, eventName: "registration" },
    });

    const tokens = await issueSessionTokens(user);
    res.status(201).json({ token: tokens.accessToken, user, ...tokens });
  } catch (err) {
    next(err);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    const input = loginSchema.parse(req.body);
    const identifier = (input.email || input.emailOrUsername || "").toLowerCase();

    const user = await prisma.user.findFirst({
      where: {
        OR: [{ email: identifier }, { username: identifier }],
      },
    });

    if (!user || !user.isActive) {
      throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email/username or password");
    }

    const valid = await bcrypt.compare(input.password, user.passwordHash);
    if (!valid) {
      throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email/username or password");
    }

    await prisma.analyticsEvent.create({
      data: {
        userId: user.id,
        eventName: "login",
      },
    });

    const tokens = await issueSessionTokens(user);
    res.json({
      token: tokens.accessToken,
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        displayName: user.displayName,
        role: user.role,
        reputation: user.reputation,
        createdAt: user.createdAt,
      },
      ...tokens,
    });
  } catch (err) {
    next(err);
  }
});

router.post("/refresh", async (req, res, next) => {
  try {
    const { refreshToken } = refreshSchema.parse(req.body);
    let payload: { sub: string };
    try {
      payload = verifyRefreshToken(refreshToken);
    } catch {
      throw new AppError(401, "INVALID_REFRESH_TOKEN", "Refresh token is invalid or expired");
    }

    const tokenHash = hashToken(refreshToken);
    const stored = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!stored || stored.revokedAt || stored.expiresAt < new Date() || !stored.user.isActive) {
      throw new AppError(401, "INVALID_REFRESH_TOKEN", "Refresh token is revoked or expired");
    }

    await prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    const tokens = await issueSessionTokens(stored.user);
    res.json(tokens);
  } catch (err) {
    next(err);
  }
});

router.post("/logout", async (req, res, next) => {
  try {
    const parsed = refreshSchema.safeParse(req.body);
    if (parsed.success) {
      await prisma.refreshToken.updateMany({
        where: { tokenHash: hashToken(parsed.data.refreshToken), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get("/me", authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.sub },
      select: {
        id: true,
        email: true,
        username: true,
        displayName: true,
        role: true,
        avatarUrl: true,
        bio: true,
        reputation: true,
        createdAt: true,
        preferences: true,
      },
    });

    if (!user) {
      throw new AppError(404, "USER_NOT_FOUND", "User not found");
    }

    res.json({ user });
  } catch (err) {
    next(err);
  }
});

export default router;
