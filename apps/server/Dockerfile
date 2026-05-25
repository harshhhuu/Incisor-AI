FROM node:22-alpine AS deps
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/server/package.json apps/server/package.json
COPY packages packages
RUN pnpm install --filter @incisor/server... --frozen-lockfile=false

FROM deps AS build
COPY apps/server apps/server
RUN pnpm --filter @incisor/server build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN corepack enable
COPY --from=build /app ./
EXPOSE 4000
CMD ["pnpm", "--filter", "@incisor/server", "start"]
