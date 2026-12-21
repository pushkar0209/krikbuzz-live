# AI Architecture & Usage — KRIKBUZZ LIVE

## Provider-Independent AI Layer (`apps/api/src/services/aiService.ts`)
- **Primary Provider**: Google Gemini (`GEMINI_API_KEY`, `GEMINI_MODEL`)
- **Fallback Provider**: Groq (`GROQ_API_KEY`, `GROQ_MODEL`)
- **Deterministic Grounded Fallback**: Used when external keys are absent or providers time out (8s timeout).

## Grounding & Safety
- **Ask the Match (`POST /api/matches/:id/ask`)**: Queries PostgreSQL (`Match`, `Innings`, `BattingScorecard`, `BowlingScorecard`, `Wicket`) first, computes verified totals/rates, and constrains the LLM to those verified facts. Off-topic questions are refused without fabricating statistics.
- **Async Ball Commentary**: `generateBallCommentaryLine` runs asynchronously after ball persistence and WebSocket broadcast so live latency is never impacted.
- **Chat Moderation**: `moderateChatContent` blocks abusive/spam messages before persistence or broadcast (HTTP 422).
