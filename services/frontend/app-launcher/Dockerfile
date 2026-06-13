FROM node:22-alpine AS dev
WORKDIR /app
COPY package.json package-lock.json* ./
COPY core/package.json ./core/
COPY services/frontend/app-launcher/package.json ./services/frontend/app-launcher/
COPY services/frontend/agent-console/package.json ./services/frontend/agent-console/
COPY services/frontend/health-dashboard/package.json ./services/frontend/health-dashboard/
COPY services/langgraph/agent-service/package.json ./services/langgraph/agent-service/
COPY services/backend/observability-agent/package.json ./services/backend/observability-agent/
RUN npm ci && npm install -g nodemon
COPY . .
RUN npm run build -w app-launcher
EXPOSE 4000
CMD ["nodemon", "--watch", "services/frontend/app-launcher/src", "--watch", "services/frontend/app-launcher/app", "--ext", "ts,tsx,css", "--exec", "npm run build -w app-launcher && node services/frontend/app-launcher/dist/server/bundle.js"]

FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json* ./
COPY core/package.json ./core/
COPY services/frontend/app-launcher/package.json ./services/frontend/app-launcher/
COPY services/frontend/agent-console/package.json ./services/frontend/agent-console/
COPY services/frontend/health-dashboard/package.json ./services/frontend/health-dashboard/
COPY services/langgraph/agent-service/package.json ./services/langgraph/agent-service/
COPY services/backend/observability-agent/package.json ./services/backend/observability-agent/
RUN npm ci
COPY . .
RUN npm run build -w app-launcher

FROM node:22-alpine AS runtime
WORKDIR /app
COPY package.json package-lock.json* ./
COPY services/frontend/app-launcher/package.json ./services/frontend/app-launcher/
RUN npm ci --omit=dev --workspace=app-launcher
COPY --from=builder /app/services/frontend/app-launcher/dist ./services/frontend/app-launcher/dist
COPY --from=builder /app/config ./config
ENV PORT=4000
EXPOSE 4000
CMD ["node", "services/frontend/app-launcher/dist/server/bundle.js"]
