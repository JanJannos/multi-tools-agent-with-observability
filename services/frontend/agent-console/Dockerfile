FROM node:22-alpine AS dev
WORKDIR /app
COPY package.json package-lock.json* ./
COPY core/package.json ./core/
COPY services/frontend/agent-console/package.json ./services/frontend/agent-console/
COPY services/langgraph/agent-service/package.json ./services/langgraph/agent-service/
COPY services/backend/observability-agent/package.json ./services/backend/observability-agent/
RUN npm ci && npm install -g nodemon
COPY . .
RUN npm run build -w agent-console
EXPOSE 4001
CMD ["nodemon", "--watch", "core", "--watch", "services/frontend/agent-console/src", "--ext", "ts,tsx,css", "--exec", "npm run build -w agent-console && node services/frontend/agent-console/dist/server/bundle.js"]

FROM node:22-alpine AS builder
WORKDIR /app
ARG API_GATEWAY_URL=http://localhost:3000
ENV API_GATEWAY_URL=$API_GATEWAY_URL
COPY package.json package-lock.json* ./
COPY services/frontend/agent-console/package.json ./services/frontend/agent-console/
RUN npm ci --workspace=agent-console
COPY . .
RUN npm run build -w agent-console

FROM node:22-alpine AS runtime
WORKDIR /app
COPY package.json package-lock.json* ./
COPY services/frontend/agent-console/package.json ./services/frontend/agent-console/
RUN npm ci --omit=dev --workspace=agent-console
COPY --from=builder /app/services/frontend/agent-console/dist ./services/frontend/agent-console/dist
COPY --from=builder /app/config ./config
ENV PORT=4001
EXPOSE 4001
CMD ["node", "services/frontend/agent-console/dist/server/bundle.js"]
