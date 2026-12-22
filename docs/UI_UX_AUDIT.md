# UI/UX Audit — KRIKBUZZ LIVE

## 1. Current Technology & Architecture
- **Frontend Framework**: Next.js `15.5.x` (App Router), React `19`, TypeScript `5.7`, Tailwind CSS v4 (`@tailwindcss/postcss`), `lucide-react`.
- **Missing UI Libraries**: Currently lacks Framer Motion, TanStack Query, Recharts, React Hook Form, Zod, and `date-fns` on the frontend, as well as a unified UI component library (`ui/` primitives, Toast system, Dialog/Drawer, Tooltip, Badge, Card, Table, Empty/Error states).
- **Styling System**: `apps/web/src/app/globals.css` uses CSS variables (`--bg`, `--surface`, `--surface-muted`, `--border`, `--text`, `--text-muted`, `--accent`, `--gold`) with mixed hardcoded Tailwind `slate-*` and `emerald-*` classes across newer pages (`matches/`, `admin/`, `ai/`, `leaderboard/`), causing visual inconsistency between earlier pages and newer pages.

## 2. Navigation & Layout Audit
- **Desktop**: Sticky `Navbar` (`h-16`) with inline search dropdown, 10 flat nav links, theme toggle, and auth buttons. On narrower desktop/tablet widths (`768px–1024px`), 10 nav links crowd the bar.
- **Mobile**: No bottom navigation bar, no mobile drawer menu, and sub-navigation tabs on `/matches/[id]` wrap without horizontal scroll affordances.

## 3. Page-by-Page UX Findings
- **Home (`/`)**: Functional data fetching, but lacks a dedicated Hero live broadcast card, live match ticker, leaderboard preview, AI insights strip, and consistent card/skeleton design.
- **Matches (`/matches`)**: Filter buttons work, but lack tournament/date filters, search input, pagination controls, and empty/error retry states.
- **Live Match Centre (`/matches/live`, `/matches/[id]/*`)**: Functional WebSocket (`useMatchSocket`), scorecard, commentary, predictions, chat, and Ask the Match; needs broadcast-grade score hierarchy, innings switcher, over timeline, run-rate/required-run-rate display, partnership/FoW visualization, Recharts over-by-over chart, and toast feedback.
- **Predictions (`/arena`, `/matches/[id]/predictions`)**: Uses raw `<input type="number">` for over selection instead of an intuitive over selector with lock/countdown badges and prediction history.
- **Leaderboard (`/leaderboard`)**: Basic table without current-user highlight, podium/top-3 visual hierarchy, or pagination.
- **Fan Chat (`/matches/[id]/chat`)**: Functional with 422/429 handling, but lacks user avatars/initials, timestamps, auto-scroll with manual scroll preservation, and report/reaction controls.
- **AI Studio (`/ai`)**: Functional 3-card layout, lacks chat-style conversational UI, suggested cricket questions, and Recharts player comparison visualization.
- **Admin (`/admin`)**: Functional simulator controls and overview counts, lacks user role management table, moderation reports queue, provider/AI health cards, and audit log viewer (all of which already exist in `/api/admin/*`).
- **Auth (`/login`, `/signup`, `/register`)**: Basic forms without password visibility toggle, React Hook Form + Zod validation, or unified design.

## 4. Accessibility & Responsiveness
- Need consistent `focus-visible` rings, ARIA labels for live regions (`aria-live="polite"`), `prefers-reduced-motion` support, and verified zero horizontal overflow from `360px` to `1920px`.
