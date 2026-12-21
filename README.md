# KRIKBUZZ LIVE
**"Every Ball. Every Fan. Every Moment. Live."**

AI-powered real-time cricket intelligence, verified historical statistics, and fan engagement platform.

## Architecture Overview
- **Frontend (`apps/web`)**: Next.js 15 App Router, React 19, TypeScript, Tailwind CSS v4, PWA + Offline Scorecard
- **Backend (`apps/api`)**: Node.js, Express, TypeScript, Prisma, PostgreSQL, Redis Pub/Sub (with in-memory fallback), WebSockets (`/ws`), JWT + bcrypt
- **Background Worker (`apps/worker`)**: Persistent worker for demo simulator monitoring & external sync
- **Domain Engine (`packages/cricket-engine`)**: Pure TypeScript cricket rules, legal-ball/over math, strike rotation, run rates, predictions, and score reconstruction
- **Database (`packages/db`)**: Normalized PostgreSQL + Prisma schema
- **Shared (`packages/shared`)**: Cricsheet types, competition configs, ODC-By attribution

## Verified Dataset (Cricsheet)
Historical match data is sourced from [Cricsheet](https://cricsheet.org/) under the [Open Data Commons Attribution License (ODC-By v1.0)](https://opendatacommons.org/licenses/by/1-0/):
- **9 Competitions**: IPL, Men's T20I, Women's T20I, ODI, Test Matches, WPL, BBL, PSL, CPL
- **230 Matches**, **67 Teams**, **1,047 Players**, **101,497 Deliveries**

## Quick Start
1. Copy `.env.example` to `.env` and configure `DATABASE_URL` and `JWT_SECRET`.
2. Install & generate:
   ```bash
   npm install
   npm run db:generate
   npx prisma db push --schema=packages/db/prisma/schema.prisma --accept-data-loss
   npx tsx packages/db/prisma/seed.ts
   ```
3. Build & run tests:
   ```bash
   npm run build --workspace=packages/shared
   npm run build --workspace=packages/db
   npm run build --workspace=packages/cricket-engine
   npm run test --workspace=packages/cricket-engine
   npm run test
   ```
4. Start development servers:
   ```bash
   npm run dev
   ```

## Test Accounts (Local Seed)
- **Admin**: `admin@krikbuzz.live` / `AdminPassword123!`
- **Fan**: `fan@krikbuzz.live` / `FanPassword123!`

## Documentation Index
- [PRD](docs/PRD.md) | [SRS](docs/SRS.md) | [Architecture](docs/ARCHITECTURE.md)
- [API Documentation](docs/API_DOCUMENTATION.md) | [Database Schema](docs/DATABASE_SCHEMA.md) | [Data Dictionary](docs/DATA_DICTIONARY.md)
- [Deployment Guide](docs/DEPLOYMENT.md) | [Testing Report](docs/TESTING.md) | [Security](docs/SECURITY.md)
- [AI Usage](docs/AI_USAGE.md) | [User Guide](docs/USER_GUIDE.md)
