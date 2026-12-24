FROM node:22-alpine AS base

WORKDIR /opt/app

COPY package.json pnpm-lock.yaml ./

RUN npm install -g corepack@latest && corepack enable pnpm && corepack install

# --

FROM base AS builder

COPY . .

RUN pnpm install --frozen-lockfile && \
    pnpm run lint && \
    pnpm run build && \
    rm -rf node_modules src/**/*.ts src/**/*.mts scripts

# --

FROM base

RUN pnpm install --frozen-lockfile --prod

COPY --from=builder /opt/app/src src

ENV NODE_OPTIONS="--enable-source-maps"

CMD ["pnpm", "run", "start-server"]
