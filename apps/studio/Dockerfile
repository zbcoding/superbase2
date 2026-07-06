# To be run in the root of the turbo monorepo
# NOTE: It's highly recommended to use the new builder, Buildkit. https://docs.docker.com/build/buildkit/
## USAGE:
# Build:        docker build . -f apps/studio/Dockerfile --target production -t studio:latest
# Run:          docker run -p 3000:3000 supabase/studio
# Deploy:       docker push supabase/studio:latest
# Clean build:
#    docker builder prune
#    docker build . -f apps/studio/Dockerfile --target production -t studio:latest --no-cache

FROM node:26-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"

# Fixes issues with Sentry CLI and SSL certificates during build
# TODO: Git is added because it's needed to build libpg, remove it once they publish a binary on the S3 bucket
RUN apt-get update -qq && \
  apt-get install -y --no-install-recommends \
  git \
  python3 \
  ca-certificates \
  build-essential && \
  rm -rf /var/lib/apt/lists/* && \
  update-ca-certificates

RUN npm install -g pnpm@12.21.0

WORKDIR /app

# Prune unneeded dependencies with turbo (from apps/ for example)
FROM base AS turbo
COPY . .

RUN pnpm dlx turbo@2.11.10 prune studio --docker

# Install dev dependencies (only if needed)
FROM base AS deps
COPY --from=turbo /app/out/json ./
COPY --from=turbo /app/out/pnpm-lock.yaml ./
COPY ./patches/ ./patches

# The production stage copies only the self-contained build output, so the
# install cache never reaches the final image.
RUN pnpm install --frozen-lockfile

# dev contains dependencies and source code not compiled
FROM deps AS dev
COPY --from=turbo /app/out/full ./
ENTRYPOINT ["docker-entrypoint.sh"]
EXPOSE 8082
CMD ["pnpm", "dev:studio"]

# Compile TanStack Start (Vite + Nitro)
FROM dev AS build

# ── SuperBase² build-time NEXT_PUBLIC_* vars ──
# vite.config.ts inlines NEXT_PUBLIC_* into the client bundle at build time, so
# these must be set when the image is built. Coolify exposes build-time env via
# `--build-arg` or its UI's "Build args" panel.
#
# Note: The GoTrue-auth flag is deliberately NOT a NEXT_PUBLIC_* var. See the
# SUPERBASE2_GOTRUE_AUTH block below and lib/superbase2/auth.ts for why.
ARG NEXT_PUBLIC_SUPERBASE2_ENABLED=true
ARG NEXT_PUBLIC_GOTRUE_URL
ENV NEXT_PUBLIC_SUPERBASE2_ENABLED=${NEXT_PUBLIC_SUPERBASE2_ENABLED}
ENV NEXT_PUBLIC_GOTRUE_URL=${NEXT_PUBLIC_GOTRUE_URL}

# ── SuperBase² runtime-only vars (no NEXT_PUBLIC_ prefix) ──
# Intentionally NOT prefixed with NEXT_PUBLIC_ so the bundler can't inline
# them and dead-code-eliminate the auth branches. Server-side code in
# lib/superbase2/auth.ts reads process.env.SUPERBASE2_GOTRUE_AUTH at runtime;
# the client receives the value via window.__SB2_RUNTIME__ injected into the
# root document. The flag can be flipped in the Coolify env panel and takes
# effect on container restart, no rebuild required.
#
# The ARG+ENV here exists so builds that want to bake in a default still
# can, but production deployments should set the runtime env var instead.
ARG SUPERBASE2_GOTRUE_AUTH=false
ENV SUPERBASE2_GOTRUE_AUTH=${SUPERBASE2_GOTRUE_AUTH}

RUN NODE_OPTIONS=--max-old-space-size=4096 pnpm --filter studio run build

# Assemble the runtime tree at /srv. Nitro's node-server output is
# self-contained (`.output/server` bundles the app with its traced
# dependencies, `.output/public` holds the client assets), so no node_modules
# install is needed. The server.js shim loads `.env` (container env vars win);
# package.json is copied so the shim runs as ESM.
RUN mkdir -p /srv/apps/studio && \
  cp -a apps/studio/.output /srv/apps/studio/.output && \
  cp apps/studio/package.json apps/studio/.env /srv/apps/studio/ && \
  printf "process.loadEnvFile(new URL('.env', import.meta.url))\nawait import('./.output/server/index.mjs')\n" > /srv/apps/studio/server.js

# Copy only compiled code and dependencies
FROM base AS production
COPY --from=build /srv ./
# The server reads PORT (the `start` script defaults it to 8082); pin it to
# the port the healthcheck and compose files expect.
ENV PORT=3000
EXPOSE 3000
ENTRYPOINT ["docker-entrypoint.sh"]
HEALTHCHECK --interval=5s --timeout=5s --retries=3 CMD node -e "fetch('http://localhost:3000/api/platform/profile').then((r) => {if (r.status !== 200) throw new Error(r.status)})"
CMD ["node", "apps/studio/server.js"]
