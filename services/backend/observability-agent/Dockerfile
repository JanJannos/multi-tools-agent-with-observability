FROM node:22-alpine AS dev
WORKDIR /app
COPY package.json package-lock.json* ./
COPY core/package.json ./core/
COPY services/backend/observability-agent/package.json ./services/backend/observability-agent/
RUN npm ci && npm install -g nodemon
COPY . .
RUN npm run build -w @observability-agent/core && npm run build -w observability-agent-service
RUN mkdir -p /app/data
EXPOSE 3000
CMD ["nodemon", "--watch", "core", "--watch", "services/backend/observability-agent/app", "--ext", "ts", "--exec", "npm run build -w @observability-agent/core && npm run build -w observability-agent-service && node services/backend/observability-agent/dist/bundle.js"]

FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json* ./
COPY core/package.json ./core/
COPY services/backend/observability-agent/package.json ./services/backend/observability-agent/
RUN npm ci
COPY . .
RUN npm run build -w @observability-agent/core
RUN npm run build -w observability-agent-service

FROM node:22-alpine AS runtime
WORKDIR /app
COPY package.json package-lock.json* ./
COPY core/package.json ./core/
COPY services/backend/observability-agent/package.json ./services/backend/observability-agent/
RUN npm ci --omit=dev --workspace=observability-agent-service --workspace=@observability-agent/core
COPY --from=builder /app/core/dist ./core/dist
COPY --from=builder /app/services/backend/observability-agent/dist ./services/backend/observability-agent/dist
COPY services/backend/observability-agent/config ./services/backend/observability-agent/config
EXPOSE 3000
CMD ["node", "services/backend/observability-agent/dist/bundle.js"]
