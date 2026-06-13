FROM node:22-alpine AS dev
WORKDIR /app
COPY package.json package-lock.json* ./
COPY core/package.json ./core/
COPY services/frontend/task-history/package.json ./services/frontend/task-history/
COPY services/frontend/agent-console/package.json ./services/frontend/agent-console/
COPY services/frontend/health-dashboard/package.json ./services/frontend/health-dashboard/
COPY services/langgraph/agent-service/package.json ./services/langgraph/agent-service/
COPY services/backend/observability-agent/package.json ./services/backend/observability-agent/
RUN npm ci && npm install -g nodemon
COPY . .
RUN npm run build -w task-history
EXPOSE 4003
CMD ["nodemon", "--watch", "services/frontend/task-history/src", "--watch", "services/frontend/task-history/app", "--ext", "ts,tsx,css", "--exec", "npm run build -w task-history && node services/frontend/task-history/dist/server/bundle.js"]

FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json* ./
COPY core/package.json ./core/
COPY services/frontend/task-history/package.json ./services/frontend/task-history/
COPY services/frontend/agent-console/package.json ./services/frontend/agent-console/
COPY services/frontend/health-dashboard/package.json ./services/frontend/health-dashboard/
COPY services/langgraph/agent-service/package.json ./services/langgraph/agent-service/
COPY services/backend/observability-agent/package.json ./services/backend/observability-agent/
RUN npm ci
COPY . .
RUN npm run build -w task-history

FROM node:22-alpine AS runtime
WORKDIR /app
COPY package.json package-lock.json* ./
COPY services/frontend/task-history/package.json ./services/frontend/task-history/
RUN npm ci --omit=dev --workspace=task-history
COPY --from=builder /app/services/frontend/task-history/dist ./services/frontend/task-history/dist
COPY --from=builder /app/config ./config
ENV PORT=4003
EXPOSE 4003
CMD ["node", "services/frontend/task-history/dist/server/bundle.js"]
