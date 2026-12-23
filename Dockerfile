# Dockerfile — Triển khai VUTECH Teacher AI trên Server nhà trường (Node 22 + Express)
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV STORAGE_MODE=local_disk

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm install --no-save tsx

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/lib ./lib
COPY --from=builder /app/sql ./sql
COPY --from=builder /app/server.ts ./server.ts

EXPOSE 3000
CMD ["npx", "tsx", "server.ts"]
