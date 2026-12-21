# Software Requirements Specification (SRS) — KRIKBUZZ LIVE

## Functional Requirements
- **FR-1 Authentication**: JWT-based `/api/auth/signup` and `/api/auth/login` with bcrypt password hashing (`cost=12`). Public signup enforces `FAN` role.
- **FR-2 Always-Live Demo Simulator**: Match ID `demo` runs continuously in the background (1 ball / 3s), persists every ball with monotonic `matchSeq`, handles innings transitions, and supports admin pause/resume/reset/step/deterministic controls.
- **FR-3 Race-Safe WebSocket Replay**: `/ws?matchId=<id>&since=<seq>` subscribes & buffers live events, replays persisted deliveries (`matchSeq > since`), flushes & deduplicates buffered frames, and streams live updates with heartbeats.
- **FR-4 Predictions & Leaderboard**: One prediction per user per `(matchId, innings, over)`, locked when over begins, settled transactionally at over end.
- **FR-5 Chat & Moderation**: 5 messages / 10 seconds rate limit, pre-broadcast moderation returning HTTP 422 for abusive/spam content.
- **FR-6 Grounded AI**: `POST /api/matches/:id/ask` computes verified facts from PostgreSQL before natural language generation and refuses off-topic/unsupported queries.

## Non-Functional Requirements
- **NFR-1 Latency**: 50 concurrent WebSocket clients receive broadcasts within 1,000 ms (measured p99 = 166 ms).
- **NFR-2 Security**: Helmet headers, CORS allowlist, Zod input validation, parameterized Prisma queries, no committed secrets.
