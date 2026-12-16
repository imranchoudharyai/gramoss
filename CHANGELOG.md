# Changelog

## v0.1.0 (2026-12-17)

Initial open-source release of **GramOSS**.

### Features
- **Web Application (`@gramoss/web`)**: Next.js 15 App Router & React 19 social platform with Home Feed, Stories & Story Highlights, Explore mosaic, snap-scroll Reels, Direct Messaging (Primary / General / Requests, Share-to-DM cards, voice clips, reactions), 24h Notes, Reposts, Tagged posts, `/p/[id]` shareable post permalinks, and Close Friends story visibility.
- **Mobile Application (`@gramoss/mobile`)**: Expo Router React Native app for iOS & Android with Feed, Explore, Create (with user tagging), Reels, Direct Inbox (with Notes & shared post previews), Notifications, and Profile (Highlights, Notes, Reposts, Saved, Tagged, Muted accounts).
- **Real-Time & Storage Infrastructure**: Server-Sent Events (`/api/events`) with Redis pub/sub and in-memory fallback, plus AWS Signature V4 S3/MinIO/R2 object storage adapter with local filesystem fallback.
- **Security & Self-Hosting**: `scrypt` password hashing, rotating HTTP-only refresh sessions, AES-256-GCM TOTP 2FA with backup codes, magic-byte upload validation, sliding-window rate limiting, `Block`/`Mute` filtering, immutable `AuditLog`, multi-stage `Dockerfile`, and `docker-compose.yml` app profile.
- **Quality & CI**: TypeScript strict checks across all 4 workspaces, ESLint, unit tests, PostgreSQL-backed API integration suite, Playwright Chromium E2E tests, and GitHub Actions CI + CodeQL.
