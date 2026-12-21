# Deployment Guide — KRIKBUZZ LIVE

## Production Topology
- **Frontend**: Vercel (`apps/web`, root directory `apps/web`, `apps/web/vercel.json`)
- **Backend API + WebSocket**: Render persistent Web Service (`Dockerfile.api` via `render.yaml`)
- **Background Worker**: Render Background Worker (`Dockerfile.worker` via `render.yaml`)
- **Database**: Neon PostgreSQL (`DATABASE_URL`)
- **Redis**: Upstash Redis (`REDIS_URL`)

## Required Production Environment Variables
See `.env.example` for the complete list (`DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `CORS_ORIGIN`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_WS_URL`, `GEMINI_API_KEY`, `GROQ_API_KEY`).

## Post-Deploy Database Setup
```bash
npx prisma db push --schema=packages/db/prisma/schema.prisma
npx tsx packages/db/prisma/seed.ts
```
