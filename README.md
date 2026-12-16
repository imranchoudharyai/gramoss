# GramOSS

An open-source, pixel-accurate social photo & short-video platform (Web + Mobile) built with **Next.js (App Router)**, **React Native (Expo)**, **TypeScript**, **Tailwind CSS**, **PostgreSQL (Prisma)**, **Redis**, and **S3-compatible object storage**.

> Designed for full visual parity across dark and light modes, clean open-source branding, and production-grade security out of the box.

## Architecture

```text
.
├── apps/
│   ├── web/          # Next.js App Router web app + REST API routes + security middleware
│   └── mobile/       # React Native (Expo Router) iOS & Android application
├── packages/
│   ├── db/           # Prisma schema, client, migrations, and seed script
│   └── shared/       # Shared TypeScript types, Zod schemas, crypto/validation & API client
├── .github/          # CI workflows, issue templates, PR template
└── docker-compose.yml
```

## Features

### Web & Mobile Pages
- **Home Feed (`/`)**: Stories carousel with gradient rings, multi-image/video post carousels, double-tap heart animation, likes, comments, saves, shares, suggested accounts sidebar.
- **Explore (`/explore`)**: Asymmetric 3-column mosaic grid with `1x2` Reel tiles, hover engagement counters, and hashtag/category filtering.
- **Reels (`/reels`)**: Full-height `9:16` snap-scroll video feed with floating action rail, audio disc, creator follow pill, and mute/play controls.
- **Direct Messages (`/direct/inbox`)**: Split-pane real-time-ready inbox with Primary/General/Requests tabs, message bubbles, reactions, and post sharing.
- **Notifications & Search**: Slide-over drawers on desktop and dedicated routes on mobile, including private account follow request approval/decline.
- **Create Modal / Screen**: Multi-step media upload, aspect ratio presets (`1:1`, `4:5`, `16:9`, `Original`), filter presets, captions, location, alt text, and privacy toggles.
- **Profile (`/[username]`)**: Exact desktop/mobile profile header, verified badge, story highlights, sticky `POSTS` / `REELS` / `SAVED` / `TAGGED` tabs, and followers/following modals.
- **Settings & Security Center (`/accounts/edit`)**: Profile editing, private account toggle, TOTP 2FA setup + backup codes, active sessions & device management, security audit log, blocked/muted accounts, and password management.

### Security Architecture
- **Password Hashing**: `scrypt` with per-user cryptographic salts and constant-time comparison (`crypto.timingSafeEqual`).
- **Session & Token Rotation**: Short-lived JWT access tokens + HTTP-only `SameSite=Lax` rotating refresh tokens stored hashed in PostgreSQL (`Session` table) with individual and bulk device revocation.
- **Two-Factor Authentication**: RFC 6238 TOTP (authenticator app QR URI + encrypted secret storage + single-use hashed backup codes).
- **Brute-Force & Rate Limiting**: Sliding-window rate limiter (Redis-backed with in-memory fallback) and account lockout after repeated failed login attempts.
- **Privacy & Safety**: Private account follower-approval gating, block/mute filtering at query boundaries, hidden-word comment filtering, content reporting (`Report`), and immutable `AuditLog` entries.
- **Transport & Browser Hardening**: Strict CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, CSRF origin checks, and magic-byte upload validation.

## Quick Start

### 1. Prerequisites
- Node.js `>= 20`
- npm `>= 10`
- Docker & Docker Compose (for PostgreSQL, Redis, MinIO) or local PostgreSQL

### 2. Setup Environment & Infrastructure
```bash
cp .env.example .env
docker compose up -d
npm install
npm run db:generate
npm run db:push
npm run db:seed
```

### 3. Run Development Servers
```bash
# Web application (http://localhost:3000)
npm run dev

# Mobile application (Expo)
npm run dev:mobile
```

### 4. Verify Quality Checks
```bash
npm run typecheck
npm run lint
npm run test
npm run test:integration --workspace=@gramoss/web
npm run test:e2e --workspace=@gramoss/web
npm run build
```

### 5. Self-Hosting & Production Deployment
- **Object Storage (S3 / MinIO / R2)**: Set `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, and optionally `S3_PUBLIC_URL` + `S3_REGION` (see `.env.example`). Requests are signed with AWS Signature V4. When omitted, uploads fall back to `apps/web/public/uploads/`.
- **Docker Production Stack**:
```bash
# Push schema before first boot (with postgres running)
npm run db:push
# Build & launch web + postgres + redis + minio
docker compose --profile app up -d --build
```
- **Real-Time Events**: Direct Messages and Notifications stream via Server-Sent Events (`/api/events`) using Redis pub/sub when `REDIS_URL` is configured, with automatic in-memory fallback.

## Contributing
Please read [CONTRIBUTING.md](./CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) before opening a pull request.

## Security
If you discover a security vulnerability, please follow [SECURITY.md](./SECURITY.md) rather than opening a public issue.

## License
MIT © GramOSS Contributors — see [LICENSE](./LICENSE).
