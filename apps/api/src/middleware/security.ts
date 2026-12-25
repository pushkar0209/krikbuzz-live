import crypto from "crypto";
import type { Request, Response, NextFunction } from "express";
import rateLimit from "express-rate-limit";
import { logger } from "../config/logger.js";

export interface SecurityEvent {
  id: string;
  timestamp: string;
  type: "SQLI_BLOCKED" | "XSS_BLOCKED" | "PATH_TRAVERSAL_BLOCKED" | "RATE_LIMIT";
  path: string;
  method: string;
  ip: string;
  detail: string;
}

const securityEvents: SecurityEvent[] = [];
const MAX_SECURITY_EVENTS = 50;

export function recordSecurityEvent(ev: Omit<SecurityEvent, "id" | "timestamp">): void {
  securityEvents.unshift({
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    ...ev,
  });
  if (securityEvents.length > MAX_SECURITY_EVENTS) {
    securityEvents.length = MAX_SECURITY_EVENTS;
  }
}

export function getSecurityEvents(): SecurityEvent[] {
  return securityEvents;
}

const SQLI_PATTERNS = [
  /(\bunion\b\s+\bselect\b)/i,
  /(\bdrop\b\s+\btable\b)/i,
  /('\s*or\s*'1'\s*=\s*'1)/i,
  /(;\s*delete\s+from\b)/i,
];

const XSS_PATTERNS = [
  /<script\b[^>]*>/i,
  /javascript\s*:/i,
  /on(error|load|click)\s*=/i,
];

const PATH_TRAVERSAL_PATTERN = /(\.\.[/\\]){2,}/;

/**
 * Zero-Trust Request Guard:
 * 1. Attaches X-Request-Id and X-Security-Policy headers.
 * 2. Inspects query & JSON body for SQLi, XSS, and Path Traversal payloads.
 */
export function securityGuard(req: Request, res: Response, next: NextFunction): void {
  const requestId = crypto.randomUUID();
  res.setHeader("X-Request-Id", requestId);
  res.setHeader("X-Security-Policy", "Krikbuzz-ZeroTrust-v1");
  res.setHeader("X-Content-Type-Options", "nosniff");

  const payload = JSON.stringify({ query: req.query, body: req.body ?? {} });
  const ip = req.ip || "unknown";

  if (PATH_TRAVERSAL_PATTERN.test(req.originalUrl) || PATH_TRAVERSAL_PATTERN.test(payload)) {
    recordSecurityEvent({
      type: "PATH_TRAVERSAL_BLOCKED",
      path: req.path,
      method: req.method,
      ip,
      detail: "Path traversal sequence blocked by WAF",
    });
    logger.warn({ requestId, path: req.path }, "Blocked path traversal attempt");
    res.status(400).json({ error: { code: "SECURITY_BLOCKED", message: "Invalid request path" } });
    return;
  }

  for (const pat of SQLI_PATTERNS) {
    if (pat.test(payload)) {
      recordSecurityEvent({
        type: "SQLI_BLOCKED",
        path: req.path,
        method: req.method,
        ip,
        detail: "SQL injection signature blocked by WAF",
      });
      logger.warn({ requestId, path: req.path }, "Blocked SQLi attempt");
      res.status(400).json({ error: { code: "SECURITY_BLOCKED", message: "Potentially unsafe input rejected" } });
      return;
    }
  }

  for (const pat of XSS_PATTERNS) {
    if (pat.test(payload)) {
      recordSecurityEvent({
        type: "XSS_BLOCKED",
        path: req.path,
        method: req.method,
        ip,
        detail: "XSS payload signature blocked by WAF",
      });
      logger.warn({ requestId, path: req.path }, "Blocked XSS attempt");
      res.status(400).json({ error: { code: "SECURITY_BLOCKED", message: "Potentially unsafe HTML/script rejected" } });
      return;
    }
  }

  next();
}

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: "RATE_LIMITED", message: "Too many auth attempts. Try again later." } },
});

export const aiRateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 90,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: "RATE_LIMITED", message: "AI rate limit exceeded. Please wait briefly." } },
});
