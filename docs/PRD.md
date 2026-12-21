# Product Requirements Document (PRD) — KRIKBUZZ LIVE

## Vision
Krikbuzz Live unifies real-time ball-by-ball match telemetry, verified Cricsheet historical statistics, skill-based over predictions, moderated fan chat, and database-grounded AI intelligence into a single commercial-grade cricket platform.

## Core Modules
1. **Live Match Centre (`/matches/live`, `/matches/demo`, `/matches/[id]`)**: Real-time WebSocket ball stream, scorecards, fall of wickets, partnerships, and AI commentary.
2. **Historical Cricket Database**: 9 Cricsheet competitions (IPL, T20I M/W, ODI, Test, WPL, BBL, PSL, CPL) with normalized teams, players, venues, and career stats.
3. **Prediction Arena (`/arena`, `/leaderboard`)**: Free-to-play over run-bucket predictions (`0-5`, `6-10`, `11+`), locked at over start, transaction-safe settlement (10 pts exact, 3 pts adjacent).
4. **Realtime Fan Community (`/matches/[id]/chat`)**: Rate-limited (5 msgs/10s) and AI-moderated chat rooms (HTTP 422 on blocked content).
5. **AI Studio (`/ai`)**: Database-grounded Ask the Match, Player Comparison, and Cricket Rules Tutor powered by Gemini with Groq and deterministic fallbacks.
6. **Admin Control Plane (`/admin`)**: Simulator controls, user/role management, moderation reports, Redis/WebSocket health, and audit logs.
7. **PWA & Offline Scorecard**: Installable manifest, service worker app shell, and cached last-known scorecard with explicit offline indicator.
