# Redesign Roadmap — KRIKBUZZ LIVE

1. **Phase 1 — Audit & Docs** *(Done)*: Audited existing frontend/backend and authored `UI_UX_AUDIT.md`, `FEATURE_INVENTORY.md`, `FRONTEND_ARCHITECTURE.md`, `DESIGN_SYSTEM.md`, `REDESIGN_ROADMAP.md`.
2. **Phase 2 — Dependencies & Design System**: Install `framer-motion`, `@tanstack/react-query`, `recharts`, `react-hook-form`, `@hookform/resolvers`, `zod`, `date-fns`, `clsx`, `tailwind-merge`. Implement centralized CSS tokens in `globals.css`, `MotionConfig`, `QueryClientProvider`, `ToastProvider`, and `components/ui/*`.
3. **Phase 3 — App Shell & Navigation**: Build responsive desktop `Navbar` (with global quick search, live shortcut, notifications, theme toggle, user menu) and mobile `MobileBottomNav` + drawer.
4. **Phase 4 — Core Cricket Experience**: Redesign `/` (Hero + live ticker + sections), `/matches` (full filters + pagination), and `MatchCentreView` (broadcast scoreboard, over timeline, Recharts over-by-over chart, scorecard, commentary, predictions, chat, Ask the Match).
5. **Phase 5 — Community, AI, Profiles & Admin**: Redesign `/leaderboard`, `/arena`, `/ai`, `/players/*`, `/teams/*`, `/competitions/*`, `/profile`, `/notifications`, `/onboarding`, `/login`, `/signup`, `/register`, `/data-quality`, and full `/admin` control plane.
6. **Phase 6 — QA & Verification**: Run `tsc --noEmit`, `next build`, and verify desktop (`1440px`) + mobile (`390px`) layouts and live API/WebSocket interactions in the browser.
