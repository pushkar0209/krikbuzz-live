import { Router } from "express";
import { env } from "../config/env.js";
import { getSecurityEvents } from "../middleware/security.js";

const router = Router();

router.get("/status", (_req, res) => {
  const events = getSecurityEvents();
  res.json({
    posture: "HARDENED",
    policyVersion: "Krikbuzz-ZeroTrust-v1",
    controls: [
      {
        name: "Helmet Security Headers (CSP, HSTS, X-Frame-Options)",
        status: "ACTIVE",
        standard: "OWASP A05:2021",
      },
      {
        name: "WAF Payload Inspector (SQLi / XSS / Path Traversal)",
        status: "ACTIVE",
        standard: "OWASP A03:2021",
      },
      {
        name: "JWT HS256 + bcrypt-12 Password Hashing",
        status: "ACTIVE",
        standard: "OWASP A07:2021",
      },
      {
        name: "Tiered Rate Limiting (Global, Auth Brute-Force, AI Compute)",
        status: "ACTIVE",
        standard: "OWASP A04:2021",
      },
      {
        name: "LLM Prompt-Injection & Output Grounding Guard",
        status: "ACTIVE",
        standard: "OWASP LLM01:2025",
      },
      {
        name: "CORS Origin Allowlist Enforcement",
        status: env.CORS_ORIGIN ? "ACTIVE" : "DEFAULT",
        standard: "OWASP A01:2021",
      },
    ],
    blockedEventsCount: events.length,
    recentEvents: events.slice(0, 10),
    timestamp: new Date().toISOString(),
  });
});

export default router;
