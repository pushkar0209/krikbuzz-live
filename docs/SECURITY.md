# Security Architecture — KRIKBUZZ LIVE

- **Authentication**: JWT (`HS256`) + bcrypt (`cost=12`) password hashing. Public `/api/auth/signup` and `/api/v1/auth/register` strictly assign `FAN` role and ignore any client-supplied role.
- **Authorization**: Server-side `authenticate` and `requireRole("ADMIN")` middleware protect `/api/admin/*` and `/api/matches/:id/simulate`.
- **Input Validation**: All request bodies and query parameters validated with `zod`.
- **HTTP & Transport Security**: `helmet` security headers, strict `CORS_ORIGIN` allowlist, Express rate limiting, and `1mb` JSON payload limit.
- **AI Prompt Injection Protection**: `sanitizeUserPrompt` rejects instruction-override attempts; `GEMINI_API_KEY` and `GROQ_API_KEY` remain strictly server-side.
- **Secrets Hygiene**: `.env` is gitignored; repository and history scanned with zero hardcoded credentials.
