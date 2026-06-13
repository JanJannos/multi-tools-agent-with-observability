FROM node:22-alpine AS dev
WORKDIR /app
COPY package.json package-lock.json* ./
COPY core/package.json ./core/
COPY services/frontend/health-dashboard/package.json ./services/frontend/health-dashboard/
COPY services/frontend/agent-console/package.json ./services/frontend/agent-console/
COPY services/langgraph/agent-service/package.json ./services/langgraph/agent-service/
COPY services/backend/observability-agent/package.json ./services/backend/observability-agent/
RUN npm ci && npm install -g nodemon
COPY . .
RUN npm run build -w health-dashboard
EXPOSE 4002
CMD ["nodemon", "--watch", "core", "--watch", "services/frontend/health-dashboard/src", "--watch", "services/frontend/health-dashboard/app", "--ext", "ts,tsx,css", "--exec", "npm run build -w health-dashboard && node services/frontend/health-dashboard/dist/server/bundle.js"]

FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json* ./
COPY core/package.json ./core/
COPY services/frontend/health-dashboard/package.json ./services/frontend/health-dashboard/
COPY services/frontend/agent-console/package.json ./services/frontend/agent-console/
COPY services/langgraph/agent-service/package.json ./services/langgraph/agent-service/
COPY services/backend/observability-agent/package.json ./services/backend/observability-agent/
RUN npm ci
COPY . .
RUN npm run build -w health-dashboard

FROM node:22-alpine AS runtime
WORKDIR /app
COPY package.json package-lock.json* ./
COPY services/frontend/health-dashboard/package.json ./services/frontend/health-dashboard/
RUN npm ci --omit=dev --workspace=health-dashboard
COPY --from=builder /app/services/frontend/health-dashboard/dist ./services/frontend/health-dashboard/dist
COPY --from=builder /app/config ./config
ENV PORT=4002
EXPOSE 4002
CMD ["node", "services/frontend/health-dashboard/dist/server/bundle.js"]
