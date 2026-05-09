# ============ 构建阶段 ============
FROM node:20-alpine AS builder

WORKDIR /app

# 先拷贝依赖声明
COPY package.json package-lock.json* ./
COPY prisma ./prisma

# 国内加速（如果是国外服务器可以去掉）
RUN npm config set registry https://registry.npmmirror.com

# 安装依赖
RUN npm ci --no-audit --no-fund
RUN npx prisma generate

# 拷贝源码
COPY . .

ENV NEXT_TELEMETRY_DISABLED=1

# 构建
RUN npm run build

# ============ 运行阶段 ============
FROM node:20-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000

# 拷贝必要产物
COPY --from=builder /app/package.json ./
COPY --from=builder /app/package-lock.json* ./
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/src ./src
COPY --from=builder /app/tsconfig.json ./
COPY --from=builder /app/next.config.mjs ./

EXPOSE 3000

# 启动前自动应用 schema 和 seed（幂等，不会覆盖已有数据）
CMD sh -c "npx prisma db push --skip-generate --accept-data-loss=false && (npm run db:seed || echo 'seed skipped') && npm run start"
