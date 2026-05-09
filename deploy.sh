#!/bin/bash
# ============================================================
# 女娲智库 · 一键部署脚本（阿里云 / 通用 Linux）
# 用法：bash deploy.sh
# 要求：已安装 Node.js 20+ 和 MySQL 8+，已创建 .env
# ============================================================

set -e

GREEN='\033[0;32m'
YELLOW='\033[0;33m'
RED='\033[0;31m'
NC='\033[0m'

log() { echo -e "${GREEN}[$(date +%H:%M:%S)] $1${NC}"; }
warn() { echo -e "${YELLOW}[$(date +%H:%M:%S)] ⚠️  $1${NC}"; }
err() { echo -e "${RED}[$(date +%H:%M:%S)] ❌ $1${NC}"; exit 1; }

# ============ 环境检查 ============

log "🔍 检查环境..."

command -v node >/dev/null 2>&1 || err "Node.js 未安装，请先 apt install nodejs"
NODE_MAJOR=$(node -v | sed 's/v\([0-9]*\).*/\1/')
if [ "$NODE_MAJOR" -lt 20 ]; then
  err "Node.js 版本过低（当前 $(node -v)），需要 20+"
fi
log "  ✓ Node.js $(node -v)"

command -v npm >/dev/null 2>&1 || err "npm 未安装"
log "  ✓ npm $(npm -v)"

command -v mysql >/dev/null 2>&1 || warn "mysql client 未安装（只影响备份/诊断，不影响部署）"

if [ ! -f ".env" ]; then
  err ".env 不存在！请参考 DEPLOY-ALIYUN.md Step 5 创建"
fi
log "  ✓ .env 存在"

if [ ! -f ".env.local" ]; then
  log "  复制 .env 到 .env.local"
  cp .env .env.local
fi

# 校验关键环境变量
set -a
source .env
set +a

[ -z "$DATABASE_URL" ] && err "DATABASE_URL 未设置"
[ -z "$ANTHROPIC_API_KEY" ] && err "ANTHROPIC_API_KEY 未设置"
log "  ✓ 环境变量就绪"

# ============ 安装依赖 ============

log "📦 安装 npm 依赖..."
npm config set registry https://registry.npmmirror.com
npm ci --no-audit --no-fund || {
  warn "npm ci 失败，尝试 npm install"
  rm -rf node_modules package-lock.json
  npm install --no-audit --no-fund
}
log "  ✓ 依赖安装完成"

# ============ 生成 Prisma Client ============

log "🔧 生成 Prisma Client..."
npx prisma generate
log "  ✓ Prisma Client ready"

# ============ 同步数据库 ============

log "🗄️  推送 schema 到 MySQL..."
npx prisma db push || err "数据库连接失败，请检查 DATABASE_URL"
log "  ✓ schema 已同步"

# ============ Seed 默认数据 ============

log "🌱 导入默认专家..."
npm run db:seed || warn "seed 失败，可能已有数据，继续"

# ============ 构建 ============

log "🏗️  构建生产版本（约 1-3 分钟）..."
if [ $(free -m | awk '/^Mem:/{print $2}') -lt 1800 ]; then
  warn "内存小于 2G，启用 --max-old-space-size=1800"
  NODE_OPTIONS="--max-old-space-size=1800" npm run build
else
  npm run build
fi
log "  ✓ 构建完成"

# ============ PM2 ============

log "🚀 配置 PM2 守护进程..."

if ! command -v pm2 >/dev/null 2>&1; then
  log "  安装 PM2..."
  npm install -g pm2
fi

mkdir -p logs

if pm2 list | grep -q "nvwaskills"; then
  log "  检测到已存在的 nvwaskills 进程，执行 reload"
  pm2 reload ecosystem.config.js
else
  log "  首次启动 nvwaskills"
  pm2 start ecosystem.config.js
  pm2 save
fi

# ============ 最终检查 ============

sleep 3
if pm2 status | grep -q "nvwaskills.*online"; then
  log "  ✓ PM2 进程 online"
else
  err "PM2 启动失败，请 pm2 logs nvwaskills 查看日志"
fi

# 测试内部可访问
HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3000/ || echo "000")
if [ "$HTTP_CODE" = "200" ]; then
  log "  ✓ HTTP 200 OK"
else
  warn "内部请求返回 HTTP $HTTP_CODE（可能还在启动，稍等 10 秒再看）"
fi

cat <<EOF

${GREEN}=====================================================${NC}
${GREEN}  🎉 部署完成！${NC}
${GREEN}=====================================================${NC}

📍 本地访问:       ${YELLOW}http://127.0.0.1:3000${NC}
📍 公网访问:       配置 Nginx 后通过 ${YELLOW}http://你的IP/${NC}

常用命令:
  pm2 status                # 查看进程
  pm2 logs nvwaskills       # 实时日志
  pm2 reload nvwaskills     # 零停机重启
  pm2 stop nvwaskills       # 停止

下一步:
  1. 配置 Nginx 反向代理（参考 DEPLOY-ALIYUN.md Step 10）
  2. （可选）申请 HTTPS 证书（Step 11）
  3. 打开浏览器，邀请专家开始聊天！

${GREEN}祝使用愉快 🙏${NC}
EOF
