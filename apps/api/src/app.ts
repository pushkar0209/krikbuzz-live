import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { env } from "./config/env.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { securityGuard, authRateLimiter, aiRateLimiter } from "./middleware/security.js";
import healthRoutes from "./routes/health.js";
import authRoutes from "./routes/auth.js";
import cricketRoutes from "./routes/cricket.js";
import preferencesRoutes from "./routes/preferences.js";
import personalizedRoutes from "./routes/personalized.js";
import matchesRealtimeRoutes from "./routes/matchesRealtime.js";
import aiRoutes from "./routes/ai.js";
import adminRoutes from "./routes/admin.js";
import notificationsRoutes from "./routes/notifications.js";
import securityRoutes from "./routes/security.js";
import cloudRoutes from "./routes/cloud.js";

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(",").map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: "1mb" }));

  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 1000,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use(limiter);
  app.use(securityGuard);

  // Health
  app.use("/health", healthRoutes);
  app.use("/api/health", healthRoutes);
  app.use("/api/v1/health", healthRoutes);

  // Auth (both /api/auth and /api/v1/auth)
  app.use("/api/auth", authRateLimiter, authRoutes);
  app.use("/api/v1/auth", authRateLimiter, authRoutes);

  // Preferences & Personalized
  app.use("/api/preferences", preferencesRoutes);
  app.use("/api/v1/preferences", preferencesRoutes);
  app.use("/api/personalized", personalizedRoutes);
  app.use("/api/v1/personalized", personalizedRoutes);

  // AI, Admin, Notifications, Security, Cloud
  app.use("/api/ai", aiRateLimiter, aiRoutes);
  app.use("/api/v1/ai", aiRateLimiter, aiRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/v1/admin", adminRoutes);
  app.use("/api/notifications", notificationsRoutes);
  app.use("/api/v1/notifications", notificationsRoutes);
  app.use("/api/security", securityRoutes);
  app.use("/api/v1/security", securityRoutes);
  app.use("/api/cloud", cloudRoutes);
  app.use("/api/v1/cloud", cloudRoutes);

  // Realtime Match endpoints (balls, predictions, leaderboard, chat, ask, simulate)
  app.use("/api", matchesRealtimeRoutes);
  app.use("/api/v1", matchesRealtimeRoutes);

  // Core Cricket Data endpoints
  app.use("/api", cricketRoutes);
  app.use("/api/v1", cricketRoutes);

  app.use((_req, res) => {
    res.status(404).json({
      error: {
        code: "NOT_FOUND",
        message: "Route not found",
      },
    });
  });

  app.use(errorHandler);
  return app;
}
