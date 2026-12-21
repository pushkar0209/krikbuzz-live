# Database Schema — KRIKBUZZ LIVE

Managed with Prisma ORM (`packages/db/prisma/schema.prisma`) on PostgreSQL.

## Core Domain Models
- **Users & Auth**: `User`, `RefreshToken`, `UserPreference`, `AuditLog`, `AnalyticsEvent`
- **Cricket Data**: `Competition`, `Season`, `Team`, `Player`, `Venue`, `Match`, `MatchPlayer`, `Innings`, `Delivery` (with unique `[matchId, matchSeq]`), `Wicket`, `BattingScorecard`, `BowlingScorecard`, `Partnership`, `PlayerStat`, `TeamStat`
- **Engagement**: `Prediction`, `PredictionResult`, `MatchWinnerPrediction`, `ChatMessage`, `ModerationReport`
- **AI & Notifications**: `AICommentary`, `AIInteraction`, `Notification`, `PushSubscription`
- **Operations & Provenance**: `SimulatorState`, `DataSource`, `DatasetImport`, `DataProvenance`
