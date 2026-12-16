# Multi-stage production image for @gramoss/web
FROM node:22-alpine AS base
WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json ./
COPY apps/web/package.json ./apps/web/
COPY apps/mobile/package.json ./apps/mobile/
COPY packages/db/package.json ./packages/db/
COPY packages/shared/package.json ./packages/shared/
RUN npm ci

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .

ENV NEXT_STANDALONE=1
ENV NEXT_TELEMETRY_DISABLED=1
ENV DATABASE_URL="postgresql://gramoss:gramoss_dev_password@postgres:5432/gramoss?schema=public"
ENV AUTH_JWT_SECRET="docker-build-access-secret-minimum-32-chars"
ENV AUTH_REFRESH_SECRET="docker-build-refresh-secret-minimum-32-chars"

RUN npm run db:generate \
  && npm run build --workspace=@gramoss/shared \
  && npm run build --workspace=@gramoss/db \
  && npm run build --workspace=@gramoss/web

FROM base AS runner
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 nextjs

COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/public ./apps/web/public

USER nextjs
EXPOSE 3000

CMD ["node", "apps/web/server.js"]
