# Frontend Architecture — KRIKBUZZ LIVE

## Directory Structure (`apps/web/src/`)
- `app/`: Next.js App Router pages (preserving all 27 routes)
- `components/`
  - `ui/`: Core design system primitives (`Button`, `Badge`, `Card`, `Input`, `Tabs`, `Skeleton`, `EmptyState`, `ErrorState`, `LiveIndicator`, `ToastProvider`)
  - `layout/`: `AppShell`, `TopNavbar`, `MobileBottomNav`, `Footer`, `PageHeader`
  - `match/`: `MatchCard`, `ScoreboardHeader`, `OverTimeline`, `ScorecardTable`, `CommentaryFeed`, `OverRunChart`, `MatchCentreView`
  - `predictions/`: `PredictionPanel`
  - `chat/`: `FanChatPanel`
  - `ai/`: `AskMatchPanel`
- `hooks/`: `useMatchSocket` (race-safe WebSocket client with exponential backoff & seq deduplication)
- `lib/`: `api.ts` (centralized typed fetch client), `utils.ts` (`cn` helper, formatters)

## State Management & Data Flow
- **Server State**: TanStack Query (`QueryClientProvider` in `Providers.tsx`) for caching, background refetching, and invalidation.
- **Realtime State**: `useMatchSocket` for `/ws?matchId=<id>&since=<seq>` live ball, AI commentary, and chat streams.
- **Auth & Theme State**: `AuthContext` + `ToastContext` in `Providers.tsx`.
- **Source of Truth**: All scores, stats, predictions, leaderboards, and AI answers come exclusively from the Express + PostgreSQL + Cricket Engine backend.
