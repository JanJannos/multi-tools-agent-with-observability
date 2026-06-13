FROM node:22-alpine AS dev
WORKDIR /app
COPY package.json package-lock.json* ./
COPY core/package.json ./core/
COPY services/langgraph/agent-service/package.json ./services/langgraph/agent-service/
RUN npm ci && npm install -g nodemon
COPY . .
RUN npm run build -w @observability-agent/core && npm run build -w agent-service
RUN mkdir -p /app/data
EXPOSE 3001
CMD ["nodemon", "--watch", "core", "--watch", "services/langgraph/agent-service/app", "--ext", "ts", "--exec", "npm run build -w @observability-agent/core && npm run build -w agent-service && node services/langgraph/agent-service/dist/bundle.js"]

FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json* ./
COPY core/package.json ./core/
COPY services/langgraph/agent-service/package.json ./services/langgraph/agent-service/
RUN npm ci
COPY . .
RUN npm run build -w @observability-agent/core
RUN npm run build -w agent-service

FROM node:22-alpine AS runtime
WORKDIR /app
COPY package.json package-lock.json* ./
COPY core/package.json ./core/
COPY services/langgraph/agent-service/package.json ./services/langgraph/agent-service/
RUN npm ci --omit=dev --workspace=agent-service --workspace=@observability-agent/core
COPY --from=builder /app/core/dist ./core/dist
COPY --from=builder /app/services/langgraph/agent-service/dist ./services/langgraph/agent-service/dist
COPY services/langgraph/agent-service/config ./services/langgraph/agent-service/config
RUN mkdir -p /app/data
EXPOSE 3001
CMD ["node", "services/langgraph/agent-service/dist/bundle.js"]
