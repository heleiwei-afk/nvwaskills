# 🚀 女娲智库 · 服务器部署文档

本文档介绍如何把 **女娲智库** 部署到一台 Linux 服务器（Ubuntu 22.04 / CentOS / Debian 通用）。

涵盖三种部署姿势，按复杂度从低到高：

| 方案 | 适合 | 难度 |
|---|---|---|
| **A. Docker Compose 一键部署** | 有 Docker 基础，想最快上线 | ⭐ |
| **B. 宝塔面板 / 原生部署** | 已有服务器面板 or 想细粒度控制 | ⭐⭐ |
| **C. Vercel + 云 MySQL** | 零运维、自动 HTTPS、国外服务器 | ⭐ |

---

## 📋 部署前准备

### 必需资源

| 项 | 要求 | 说明 |
|---|---|---|
| **服务器** | 2C / 2G 内存 / 20G 硬盘起步 | Node.js 应用 + MySQL 同机 |
| **域名** | 1 个 + 完成备案（国内服务器） | 或直接用 IP 访问 |
| **Node.js** | 20.x 或 22.x | 推荐 20 LTS |
| **MySQL** | 8.0+ | 8.0 最佳，5.7 也能用 |
| **Claude API Key** | [console.anthropic.com](https://console.anthropic.com/) 或兼容代理 | 付费账号 |
| **内存** | 建议 4G+ | `npm run build` 时峰值约 1.5G |

### 端口规划

| 端口 | 用途 | 对外 |
|---|---|---|
| 80 / 443 | Nginx / HTTPS | ✅ 必开 |
| 3000 | Next.js 内部 | ❌ 仅 127.0.0.1 |
| 3306 | MySQL | ❌ 仅 127.0.0.1 |

---

## 🅰️ 方案 A：Docker Compose 一键部署（推荐）

### 前置：安装 Docker

```bash
# Ubuntu / Debian
curl -fsSL https://get.docker.com | bash
sudo systemctl enable --now docker
sudo usermod -aG docker $USER    # 重新登录生效
```

### 步骤 1：拉代码

```bash
mkdir -p /opt && cd /opt
git clone <你的仓库地址> nvwaskills
cd nvwaskills
```

### 步骤 2：创建 Dockerfile

在项目根目录创建 `Dockerfile`：

```dockerfile
# ========== 构建阶段 ==========
FROM node:20-alpine AS builder

WORKDIR /app

# 安装依赖
COPY package.json package-lock.json* ./
COPY prisma ./prisma
RUN npm ci --no-audit --no-fund
RUN npx prisma generate

# 构建
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# ========== 运行阶段 ==========
FROM node:20-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# 仅拷贝必要文件
COPY --from=builder /app/package.json ./
COPY --from=builder /app/package-lock.json* ./
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/src ./src

EXPOSE 3000

# 启动前自动跑 prisma db push + seed（幂等）
CMD sh -c "npx prisma db push --skip-generate && npm run db:seed || true; npm run start"
```

### 步骤 3：创建 docker-compose.yml

```yaml
services:
  mysql:
    image: mysql:8.0
    container_name: nvwa-mysql
    restart: always
    environment:
      MYSQL_ROOT_PASSWORD: ${MYSQL_ROOT_PASSWORD}
      MYSQL_DATABASE: nvwaskills
    command:
      - --character-set-server=utf8mb4
      - --collation-server=utf8mb4_unicode_ci
    volumes:
      - mysql-data:/var/lib/mysql
    networks:
      - nvwa-net
    healthcheck:
      test: ["CMD", "mysqladmin", "ping", "-h", "localhost", "-uroot", "-p${MYSQL_ROOT_PASSWORD}"]
      interval: 5s
      retries: 20

  app:
    build: .
    container_name: nvwa-app
    restart: always
    depends_on:
      mysql:
        condition: service_healthy
    environment:
      DATABASE_URL: mysql://root:${MYSQL_ROOT_PASSWORD}@mysql:3306/nvwaskills
      ANTHROPIC_API_KEY: ${ANTHROPIC_API_KEY}
      ANTHROPIC_BASE_URL: ${ANTHROPIC_BASE_URL}
      CLAUDE_MODEL: ${CLAUDE_MODEL:-claude-sonnet-4-5-20250929}
      NEXT_PUBLIC_SITE_NAME: ${NEXT_PUBLIC_SITE_NAME:-女娲智库}
      NEXT_PUBLIC_SITE_URL: ${NEXT_PUBLIC_SITE_URL}
    ports:
      - "127.0.0.1:3000:3000"
    networks:
      - nvwa-net

volumes:
  mysql-data:

networks:
  nvwa-net:
```

### 步骤 4：创建 .env 文件

```bash
cat > .env <<'EOF'
MYSQL_ROOT_PASSWORD=请换成你的强密码
ANTHROPIC_API_KEY=sk-ant-xxxxxxxxxxxxxxxx
ANTHROPIC_BASE_URL=https://api.anthropic.com
CLAUDE_MODEL=claude-sonnet-4-5-20250929
NEXT_PUBLIC_SITE_NAME=女娲智库
NEXT_PUBLIC_SITE_URL=https://你的域名.com
EOF

chmod 600 .env
```

> 如果使用 4sapi 之类的第三方代理，把 `ANTHROPIC_BASE_URL` 改成代理地址（例如 `https://4sapi.com`）

### 步骤 5：启动

```bash
docker compose up -d --build

# 查看日志
docker compose logs -f app

# 健康检查
curl http://127.0.0.1:3000/api/taxonomy
```

首次启动约 5-10 分钟（镜像构建 + npm install + build）。

### 步骤 6：配置 Nginx + HTTPS

见后文 [Nginx 反向代理](#-nginx--https-配置) 章节，方案通用。

### 日常运维

```bash
# 停止
docker compose down

# 重启
docker compose restart app

# 更新代码
git pull
docker compose up -d --build

# 数据库进入
docker compose exec mysql mysql -uroot -p nvwaskills

# 备份数据库
docker compose exec mysql mysqldump -uroot -p$MYSQL_ROOT_PASSWORD nvwaskills > backup-$(date +%F).sql
```

---

## 🅱️ 方案 B：原生部署（不用 Docker）

### 步骤 1：安装 Node.js 20

```bash
# Ubuntu / Debian
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo bash -
sudo apt install -y nodejs

# CentOS / RHEL
curl -fsSL https://rpm.nodesource.com/setup_20.x | sudo bash -
sudo yum install -y nodejs

# 验证
node -v    # v20.x.x
npm -v
```

### 步骤 2：安装 MySQL 8

```bash
# Ubuntu 22.04
sudo apt update
sudo apt install -y mysql-server
sudo systemctl enable --now mysql
sudo mysql_secure_installation    # 设置 root 密码

# CentOS 9
sudo dnf install -y mysql-server
sudo systemctl enable --now mysqld
```

创建库 + 专用账号（建议不要用 root）：

```bash
sudo mysql -uroot -p
```

```sql
CREATE DATABASE nvwaskills CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'nvwa'@'localhost' IDENTIFIED BY '你的强密码';
GRANT ALL PRIVILEGES ON nvwaskills.* TO 'nvwa'@'localhost';
FLUSH PRIVILEGES;
EXIT;
```

### 步骤 3：拉代码 + 安装依赖

```bash
# 建议非 root 用户操作
sudo useradd -m -s /bin/bash nvwa
sudo su - nvwa

mkdir -p ~/apps && cd ~/apps
git clone <你的仓库地址> nvwaskills
cd nvwaskills

# 安装（国内服务器建议换源）
npm config set registry https://registry.npmmirror.com
npm ci --omit=dev=false --no-audit --no-fund
```

### 步骤 4：配置环境变量

```bash
cat > .env <<'EOF'
DATABASE_URL="mysql://nvwa:你的强密码@localhost:3306/nvwaskills"
ANTHROPIC_API_KEY="sk-ant-xxxxxxxx"
ANTHROPIC_BASE_URL="https://api.anthropic.com"
CLAUDE_MODEL="claude-sonnet-4-5-20250929"
NEXT_PUBLIC_SITE_NAME="女娲智库"
NEXT_PUBLIC_SITE_URL="https://你的域名.com"
EOF

chmod 600 .env
cp .env .env.local
```

### 步骤 5：初始化数据库

```bash
npx prisma generate
npx prisma db push
npm run db:seed
```

看到 `✅ Seed 完成！` 表示 14 位默认专家已入库。

### 步骤 6：构建生产版本

```bash
npm run build
```

### 步骤 7：用 PM2 守护进程

```bash
# 安装 pm2
sudo npm install -g pm2

# 创建 pm2 配置
cat > ecosystem.config.js <<'EOF'
module.exports = {
  apps: [{
    name: 'nvwaskills',
    script: 'npm',
    args: 'run start',
    cwd: '/home/nvwa/apps/nvwaskills',
    instances: 1,
    exec_mode: 'fork',
    env: {
      NODE_ENV: 'production',
      PORT: 3000,
    },
    max_memory_restart: '1G',
    error_file: './logs/pm2-err.log',
    out_file: './logs/pm2-out.log',
    merge_logs: true,
    time: true,
  }]
};
EOF

mkdir -p logs
pm2 start ecosystem.config.js
pm2 save

# 开机自启
sudo env PATH=$PATH:/usr/bin pm2 startup systemd -u nvwa --hp /home/nvwa
```

### 常用 PM2 命令

```bash
pm2 status                 # 查看状态
pm2 logs nvwaskills        # 实时日志
pm2 restart nvwaskills     # 重启
pm2 reload nvwaskills      # 零停机重启
pm2 stop nvwaskills        # 停止
pm2 monit                  # 监控
```

---

## 🅾️ 方案 C：Vercel + 云 MySQL

适合海外服务器、零运维。

### 步骤 1：准备云 MySQL

任选其一：

- **PlanetScale** （免费档够用）https://planetscale.com
- **阿里云 RDS MySQL** （国内推荐）
- **TiDB Cloud Serverless** （免费）https://tidbcloud.com
- **Neon** / **Supabase**（它们主打 PostgreSQL，如果用 PG 需改 `schema.prisma` 的 provider）

创建库 `nvwaskills`，拿到连接串形如：
```
mysql://user:pass@host:3306/nvwaskills?sslaccept=strict
```

### 步骤 2：Vercel 部署

1. Push 代码到 GitHub
2. 在 Vercel 控制台 → "Add New Project" → 选仓库
3. 构建设置：
   - Framework Preset: **Next.js**（自动识别）
   - Build Command: `npm run build`
   - Install Command: `npm ci`

4. 环境变量：
   ```
   DATABASE_URL          = mysql://...
   ANTHROPIC_API_KEY     = sk-ant-xxx
   ANTHROPIC_BASE_URL    = https://api.anthropic.com
   CLAUDE_MODEL          = claude-sonnet-4-5-20250929
   NEXT_PUBLIC_SITE_NAME = 女娲智库
   NEXT_PUBLIC_SITE_URL  = https://<你的-vercel-域名>.vercel.app
   ```

5. 点 "Deploy"

### 步骤 3：首次初始化 DB

本地操作（`.env.local` 填云 MySQL 地址）：

```bash
npx prisma db push
npm run db:seed
```

或在 Vercel Postdeploy Hook 里执行（更优雅）。

### Vercel 注意事项

- **SSE 流式响应**：Next.js Route Handler 本身支持 SSE，Vercel 默认 Edge 函数有 25s 超时 → 克隆专家用 Node.js runtime + `maxDuration: 300`（代码里已有 `export const runtime = "nodejs"` + `maxDuration`，但 Vercel Hobby 免费档最长 10s，**Pro 档才支持 300s**）
- **Hobby 档的局限**：克隆一个完整专家需要 4 步 LLM 调用，通常超过 10s → 建议 **Pro 档**（$20/月）

---

## 🔒 Nginx + HTTPS 配置

> 方案 A / B 都需要。方案 C（Vercel）自带 HTTPS 可跳过。

### 安装 Nginx + Certbot

```bash
# Ubuntu / Debian
sudo apt install -y nginx certbot python3-certbot-nginx

# CentOS
sudo dnf install -y nginx certbot python3-certbot-nginx
```

### 创建站点配置

```bash
sudo vim /etc/nginx/conf.d/nvwaskills.conf
```

```nginx
server {
    listen 80;
    server_name 你的域名.com www.你的域名.com;

    # 文件上传大小限制（预留未来头像上传）
    client_max_body_size 10M;

    # ====== 关键：SSE 流式支持 ======
    location /api/clone {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # SSE 必须的设置：
        proxy_set_header Connection '';
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
        chunked_transfer_encoding on;
    }

    location /api/answer {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header Connection '';
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 180s;
        chunked_transfer_encoding on;
    }

    location /api/group-chat {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header Connection '';
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 300s;
        chunked_transfer_encoding on;
    }

    location /api/chat {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header Connection '';
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 180s;
        chunked_transfer_encoding on;
    }

    # ====== 普通路由 ======
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }

    # 静态资源缓存
    location /_next/static/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_cache_valid 200 1y;
        add_header Cache-Control "public, max-age=31536000, immutable";
    }
}
```

### 测试 + 启动

```bash
sudo nginx -t
sudo systemctl enable --now nginx
sudo systemctl reload nginx
```

### 申请 HTTPS 证书

```bash
sudo certbot --nginx -d 你的域名.com -d www.你的域名.com
# 按提示选 2 (强制 HTTPS)
```

Certbot 会自动写入 SSL 配置并设置自动续期。

### 验证

浏览器访问 `https://你的域名.com`，看到女娲智库首页即成功。

---

## 🛡️ 安全加固

### 1. 防火墙

```bash
# Ubuntu ufw
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp      # SSH
sudo ufw allow 80/tcp      # HTTP
sudo ufw allow 443/tcp     # HTTPS
sudo ufw enable

# CentOS firewalld
sudo firewall-cmd --permanent --add-service=ssh
sudo firewall-cmd --permanent --add-service=http
sudo firewall-cmd --permanent --add-service=https
sudo firewall-cmd --reload
```

### 2. MySQL 仅本地监听

`/etc/mysql/mysql.conf.d/mysqld.cnf` 确认：
```
bind-address = 127.0.0.1
```
重启：`sudo systemctl restart mysql`

### 3. 非 root 运行 Node.js

使用方案 B 时，务必创建专用账号（已在步骤 3 示范）。

### 4. .env 文件权限

```bash
chmod 600 .env .env.local
```

### 5. 敏感字段别入仓库

`.gitignore` 已包含 `.env*`，务必核对。

---

## 📊 监控 / 日志

### 应用日志

```bash
# Docker
docker compose logs --tail=200 -f app

# PM2
pm2 logs nvwaskills --lines 200

# 原生日志
tail -f /home/nvwa/apps/nvwaskills/logs/pm2-out.log
```

### 数据库大小

```sql
SELECT
  table_name,
  ROUND((data_length + index_length) / 1024 / 1024, 2) AS MB,
  table_rows
FROM information_schema.tables
WHERE table_schema = 'nvwaskills'
ORDER BY MB DESC;
```

### Claude API 用量

登录 [console.anthropic.com](https://console.anthropic.com/) → Usage 查看。

建议设置**预算告警**防止被刷。

---

## 💾 备份策略

### 数据库自动备份（每日）

```bash
sudo crontab -e
```

加入：

```cron
# 每日凌晨 3 点备份，保留 14 天
0 3 * * * mysqldump -unvwa -p'你的密码' nvwaskills | gzip > /backup/nvwa-$(date +\%F).sql.gz && find /backup -name "nvwa-*.sql.gz" -mtime +14 -delete
```

Docker 方案：

```cron
0 3 * * * docker exec nvwa-mysql sh -c 'mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" nvwaskills' | gzip > /backup/nvwa-$(date +\%F).sql.gz
```

### 恢复

```bash
gunzip < /backup/nvwa-2026-04-23.sql.gz | mysql -unvwa -p nvwaskills
```

---

## 🔄 代码更新流程

### 方案 A（Docker）

```bash
cd /opt/nvwaskills
git pull
docker compose up -d --build
docker compose logs -f app
```

### 方案 B（原生）

```bash
cd ~/apps/nvwaskills
git pull
npm ci
npx prisma generate
npx prisma db push           # 有 schema 变化时
npm run build
pm2 reload nvwaskills        # 零停机
```

### Schema 变更怎么处理

如果拉取的新代码里 `prisma/schema.prisma` 改了字段：

```bash
npx prisma db push           # 同步到数据库（非破坏性）
# 或（生产推荐）
npx prisma migrate deploy    # 如果你用 migrations
```

如果有**新默认专家**或分类：

```bash
npm run db:seed              # seed 是 upsert，不会重复
```

---

## 🐛 常见问题

### Q1. 首次访问白屏 / 样式错乱

**现象**：HTML 返回了但 CSS 404。

**原因**：可能 `.next/` 缓存被旧产物污染。

**解决**：
```bash
rm -rf .next
npm run build
pm2 reload nvwaskills
```

### Q2. 克隆专家失败 "ANTHROPIC_API_KEY 未配置"

检查环境变量：
```bash
# 方案 B
cat ~/apps/nvwaskills/.env | grep ANTHROPIC

# 方案 A
docker compose exec app env | grep ANTHROPIC
```

### Q3. SSE 流式中断 / 502 Bad Gateway

大概率 Nginx `proxy_buffering` 没关。确认 [Nginx 配置](#-nginx--https-配置) 里的 `proxy_buffering off; proxy_cache off;` 存在。

### Q4. Claude API 超时

- 检查服务器到 API 的网络：`curl -I https://api.anthropic.com`
- 国内服务器建议用代理（在 `ANTHROPIC_BASE_URL` 设置）
- 或用 4sapi / 其他兼容代理

### Q5. 数据库连接失败 "Access denied"

```bash
# 重置密码
sudo mysql -uroot -p
```
```sql
ALTER USER 'nvwa'@'localhost' IDENTIFIED BY '新密码';
FLUSH PRIVILEGES;
```

### Q6. Prisma "Environment variable not found: DATABASE_URL"

Prisma CLI 只读 `.env`，不读 `.env.local`：
```bash
cp .env.local .env
```

### Q7. 内存不足 build 失败

```bash
NODE_OPTIONS="--max-old-space-size=2048" npm run build
```

或加 swap：
```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

### Q8. 端口被占用

```bash
# 查看 3000 端口占用
sudo lsof -i :3000
sudo fuser -k 3000/tcp    # 强杀
```

### Q9. 备案 / 域名问题

- **国内服务器**必须备案才能绑定域名
- 未备案 → 先用 IP 访问，或用 **香港/海外服务器** 绑定未备案域名
- 备案期间可以用 `ip:端口` 访问（修改 Nginx `server_name _;`）

---

## ✅ 部署后验证清单

- [ ] 首页 `https://你的域名.com/` 正常打开，样式完整
- [ ] 专家世界 `/experts` 看到 14 位官方专家
- [ ] 随便点一位专家 `/experts/steve-jobs`，页面有心智模型
- [ ] 发一个问题 `/plaza/new`，邀请 2 位专家，**选聊天模式**
- [ ] 进入问题详情页：两位专家按顺序各说 1 次（**不重复**）
- [ ] 输入追问，两位再次依次发言（互相有回应）
- [ ] F5 刷新页面，不会重新触发群聊，历史记录完整回放
- [ ] 克隆一个新专家（例如"王兴"），5 步完成，入库可见
- [ ] 移动端（手机浏览器）访问，底部 Tab 导航正常

---

## 📞 支持

- 项目仓库：`<git-url>`
- 女娲 skill 原版：https://github.com/alchaincyf/nuwa-skill
- Claude API 文档：https://docs.anthropic.com
- Prisma 文档：https://www.prisma.io/docs

---

## 📌 一张图总结

```
┌─────────────────────────────────────────────────────────┐
│                   用户浏览器                              │
└────────────────────┬────────────────────────────────────┘
                     │ HTTPS
                     ▼
┌─────────────────────────────────────────────────────────┐
│          Nginx (80/443) + Certbot 自动续期               │
│          • HTTPS 终端                                    │
│          • SSE 透传（proxy_buffering off）               │
│          • 静态资源缓存                                   │
└────────────────────┬────────────────────────────────────┘
                     │ http://127.0.0.1:3000
                     ▼
┌─────────────────────────────────────────────────────────┐
│     Next.js 14 (PM2 / Docker)                           │
│     • 前端 SSR + RSC                                     │
│     • API Routes（SSE 流式）                             │
│     • 路由：/api/clone  /api/answer  /api/group-chat    │
└──────────┬──────────────────────────┬───────────────────┘
           │                          │
           │ Prisma                   │ HTTPS
           ▼                          ▼
┌──────────────────┐      ┌─────────────────────────────┐
│  MySQL 8         │      │  Anthropic Claude API       │
│  • Expert        │      │  （或 4sapi 等兼容代理）      │
│  • Question      │      └─────────────────────────────┘
│  • ChatSession   │
│  • ChatMessage   │
└──────────────────┘
```

---

**部署成功后，请把 `ANTHROPIC_API_KEY` 妥善保管，定期轮换。** 🔐

祝部署顺利！有问题随时开 issue。
