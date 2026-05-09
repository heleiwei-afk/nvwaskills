# 🚀 女娲智库 · 阿里云服务器部署指南

> 本文档是**阿里云**专用部署手册，从 0 到上线，约 30-60 分钟。

---

## 📦 前置准备

### 1. 阿里云服务器（ECS）配置

| 项 | 最低 | 推荐 | 备注 |
|---|---|---|---|
| 实例规格 | 2 核 2G | **2 核 4G** | 4G 能跑 `npm run build` 不崩 |
| 系统盘 | 20G | 40G SSD | |
| 带宽 | 1Mbps | 3-5Mbps | 首次下载依赖/镜像用 |
| 操作系统 | **Ubuntu 22.04 LTS** | Ubuntu 22.04 LTS | 本文档基于此 |
| 地域 | 香港 / 海外 | 香港 | ⚠️ **重要见下** |

### 2. 地域选择（非常重要）

**Claude API 在中国大陆不能直接访问！**必须选以下一种：

- ✅ **香港 / 新加坡 / 硅谷** ECS → 直连 `api.anthropic.com`
- ✅ **中国大陆 ECS** + API 代理 → 用 `https://4sapi.com` 或其他兼容代理
- ❌ 中国大陆 ECS 直连 Anthropic → 必然失败

**本文档假设你用"大陆 ECS + API 代理"方案**（你当前已在用 4sapi.com）。

如果你用香港 ECS，把 `ANTHROPIC_BASE_URL` 留空即可。

### 3. 域名 & 备案

- 国内 ECS 必须**备案**才能绑定域名
- 备案期间可以用**公网 IP** 直接访问（后文有配置说明）
- 香港/海外 ECS 不需要备案

### 4. 安全组开放端口

在阿里云控制台 → ECS → 安全组，开放：

| 端口 | 协议 | 来源 | 用途 |
|---|---|---|---|
| 22 | TCP | 你的 IP | SSH（建议不开给 0.0.0.0/0） |
| 80 | TCP | 0.0.0.0/0 | HTTP |
| 443 | TCP | 0.0.0.0/0 | HTTPS |

---

## 🎯 部署总览

```
┌────────────────────────────────────────────┐
│  1. 上传代码压缩包到 ECS                     │
│  2. 安装 Node.js 20 + MySQL 8              │
│  3. 配置环境变量（.env）                     │
│  4. 初始化数据库 + 导入 14 位默认专家         │
│  5. 构建生产版本                             │
│  6. PM2 守护进程                            │
│  7. Nginx 反向代理 + HTTPS（可选）          │
└────────────────────────────────────────────┘
```

总耗时：熟手 30 分钟，新手 60 分钟。

---

## 🚀 Step 1: 上传代码

### 方式 A：用你刚拿到的 zip 包（推荐）

在**本地** Mac/Windows 终端：

```bash
# 把压缩包上传到服务器（把下面的 IP 换成你的 ECS 公网 IP）
scp nvwaskills-deploy.zip root@你的ECS公网IP:/root/
```

输入服务器密码后即可。

### 方式 B：Git clone（如果代码已推到仓库）

SSH 登录服务器后：

```bash
ssh root@你的ECS公网IP
cd /opt
git clone <你的仓库地址> nvwaskills
cd nvwaskills
```

---

## 🚀 Step 2: SSH 登录服务器

```bash
ssh root@你的ECS公网IP
```

建议**后续都用 root 操作**（简化教程），生产环境可以后续创建专用账号。

---

## 🚀 Step 3: 安装 Node.js 20

```bash
# 换成阿里云镜像源（加速）
sed -i 's|http://.*archive.ubuntu.com|http://mirrors.aliyun.com|g' /etc/apt/sources.list
sed -i 's|http://.*security.ubuntu.com|http://mirrors.aliyun.com|g' /etc/apt/sources.list

apt update

# 安装 Node 20
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs

# 验证
node -v       # 应该 v20.x.x
npm -v

# 换 npm 源（国内加速）
npm config set registry https://registry.npmmirror.com
```

---

## 🚀 Step 4: 安装 MySQL 8

```bash
apt install -y mysql-server

# 启动并开机自启
systemctl enable --now mysql

# 检查运行
systemctl status mysql
```

### 设置 root 密码 + 创建业务库

```bash
# 首次进入（Ubuntu 22.04 默认 root 免密）
mysql -u root
```

在 MySQL 里执行：

```sql
-- 设置 root 密码（请换成你自己的强密码）
ALTER USER 'root'@'localhost' IDENTIFIED WITH mysql_native_password BY '你的MySQL强密码';

-- 创建业务账号（不用 root 跑应用）
CREATE USER 'nvwa'@'localhost' IDENTIFIED BY '你的应用密码';

-- 创建数据库
CREATE DATABASE nvwaskills CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 授权
GRANT ALL PRIVILEGES ON nvwaskills.* TO 'nvwa'@'localhost';
FLUSH PRIVILEGES;

EXIT;
```

### 验证

```bash
mysql -unvwa -p -e "SHOW DATABASES;"
# 应该看到 nvwaskills
```

---

## 🚀 Step 5: 解压代码 + 配置环境

```bash
cd /root
unzip nvwaskills-deploy.zip -d nvwaskills
cd nvwaskills

ls   # 应该能看到 src/ prisma/ package.json 等
```

### 创建 .env 文件

```bash
cat > .env <<'EOF'
DATABASE_URL="mysql://nvwa:你的应用密码@localhost:3306/nvwaskills"
ANTHROPIC_API_KEY="sk-ant-xxxxxxxxxxxxxxxx"
ANTHROPIC_BASE_URL="https://4sapi.com"
CLAUDE_MODEL="claude-sonnet-4-5-20250929"
NEXT_PUBLIC_SITE_NAME="女娲智库"
NEXT_PUBLIC_SITE_URL="http://你的ECS公网IP"
EOF

# 复制一份给 Next.js 运行时读
cp .env .env.local

# 保护文件权限
chmod 600 .env .env.local
```

> **说明**：
> - Prisma CLI 只读 `.env`，不读 `.env.local`
> - Next.js 运行时读 `.env.local`
> - 所以两份都要有
> - `NEXT_PUBLIC_SITE_URL` 是用户访问的地址，备案后替换为你的域名

---

## 🚀 Step 6: 安装依赖 + 初始化数据库

```bash
# 安装依赖（约 2-5 分钟）
npm ci --no-audit --no-fund

# 生成 Prisma Client
npx prisma generate

# 推送 schema 建表
npx prisma db push

# 导入 14 位默认专家（乔布斯、马斯克、张雪峰等）
npm run db:seed
```

看到以下输出表示成功：

```
🌱 开始 seed...
📁 创建分类...
📋 创建板块...
🧑‍🎓 创建 14 位默认专家...
  ✓ 🍎 乔布斯
  ✓ 🚀 马斯克
  ...
✅ Seed 完成！
```

---

## 🚀 Step 7: 构建生产版本

```bash
# 构建（约 1-3 分钟）
npm run build
```

如果 **2G 内存不够**报错，临时加 swap：

```bash
fallocate -l 2G /swapfile
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab

# 再 build
NODE_OPTIONS="--max-old-space-size=2048" npm run build
```

看到 `✓ Compiled successfully` 即成功。

---

## 🚀 Step 8: 测试启动

先不挂 PM2，手动试一次：

```bash
npm run start
```

打开**另一个终端**再 SSH 进来：

```bash
curl http://127.0.0.1:3000/api/taxonomy
# 应返回 { categories: [...], boards: [...] }
```

成功后回第一个终端按 `Ctrl+C` 停掉，准备用 PM2 守护。

---

## 🚀 Step 9: PM2 守护进程

```bash
# 全局安装 PM2
npm install -g pm2

# 启动（使用项目自带的 ecosystem.config.js）
pm2 start ecosystem.config.js

# 保存当前进程
pm2 save

# 开机自启
pm2 startup systemd
# 会打印一条命令，按提示复制执行，例如:
# sudo env PATH=$PATH:/usr/bin pm2 startup systemd -u root --hp /root
```

### PM2 常用命令

```bash
pm2 status                    # 查看状态
pm2 logs nvwaskills           # 实时日志
pm2 logs nvwaskills --lines 200
pm2 restart nvwaskills        # 重启
pm2 reload nvwaskills         # 零停机重启（推荐）
pm2 stop nvwaskills           # 停止
pm2 monit                     # 监控面板
```

验证：

```bash
pm2 status
# 应看到 nvwaskills online

curl http://127.0.0.1:3000/
# 应返回 HTML
```

---

## 🚀 Step 10: 安装 Nginx + 反向代理

### 安装

```bash
apt install -y nginx
systemctl enable --now nginx
```

### 创建站点配置

```bash
cat > /etc/nginx/conf.d/nvwaskills.conf <<'EOF'
# 暂时用 IP 访问（未备案或未绑域名）
server {
    listen 80 default_server;
    server_name _;

    client_max_body_size 10M;

    # ========== SSE 流式响应路由 ==========
    # 关键：必须关 buffering，否则用户看不到流式效果
    location ~ ^/api/(clone|answer|chat|group-chat) {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Connection '';

        # SSE 必需
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
        chunked_transfer_encoding on;
    }

    # ========== 普通路由 ==========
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

    # ========== 静态资源长缓存 ==========
    location /_next/static/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_cache_valid 200 1y;
        add_header Cache-Control "public, max-age=31536000, immutable";
    }
}
EOF
```

### 测试 + 重启

```bash
nginx -t
systemctl reload nginx
```

### 验证

浏览器访问：`http://你的ECS公网IP/`

看到女娲智库首页即成功！🎉

---

## 🔒 Step 11: HTTPS（可选，有域名且已备案）

### 前提

- 已经在阿里云 DNS 把域名 A 记录指向 ECS 公网 IP
- 国内 ECS 要已完成 ICP 备案

### 修改 Nginx 配置

```bash
vim /etc/nginx/conf.d/nvwaskills.conf
```

把 `server_name _;` 改成：

```nginx
server_name 你的域名.com www.你的域名.com;
```

`nginx -t && systemctl reload nginx`

### 申请 Let's Encrypt 证书

```bash
apt install -y certbot python3-certbot-nginx

certbot --nginx -d 你的域名.com -d www.你的域名.com
# 按提示输入邮箱 → 选 2（强制 HTTPS）
```

Certbot 会自动修改 Nginx 配置并加上 SSL，自动续期也已配好。

**别忘更新 `.env`**：

```bash
sed -i 's|NEXT_PUBLIC_SITE_URL=.*|NEXT_PUBLIC_SITE_URL="https://你的域名.com"|' /root/nvwaskills/.env
cp /root/nvwaskills/.env /root/nvwaskills/.env.local
pm2 reload nvwaskills
```

---

## ✅ 部署完成 Checklist

在浏览器逐项验证：

- [ ] `http://你的IP/` 或 `https://你的域名.com/` → 首页正常
- [ ] 紫色 Hero 区、3 个按钮（克隆专家 / 我要提问 / 逛问题广场）都显示
- [ ] 底部向下滚，能看到 14 位热门专家卡片
- [ ] 进入"专家世界" → 看到分类筛选 + 14 位专家
- [ ] 点开任意专家详情页 → 心智模型/启发式/DNA/边界完整
- [ ] 发一个问题（选**聊天模式**，邀请 2 位专家）
  - 进入详情页后两位专家按顺序各发言 1 次（**不重复**）
  - 输入追问，两位再各 1 次
  - F5 刷新，历史回放，**不会再次触发群聊**
- [ ] 创建新专家（输入"雷军"等）→ 5 步流式完成
- [ ] 手机浏览器访问 → 底部 Tab 导航正常

---

## 🔧 日常运维

### 查看日志

```bash
pm2 logs nvwaskills --lines 100
```

### 更新代码

```bash
cd /root/nvwaskills

# 上传新代码包
# （在本地执行）scp nvwaskills-deploy.zip root@IP:/root/

# 服务器上操作
# 备份
cp -r /root/nvwaskills /root/nvwaskills-backup-$(date +%F)

# 解压覆盖
unzip -o /root/nvwaskills-deploy.zip -d /root/nvwaskills
cd /root/nvwaskills

# 重装依赖（如果 package.json 变了）
npm ci --no-audit --no-fund

# 有 schema 变化
npx prisma generate
npx prisma db push

# 新增默认专家
npm run db:seed

# 重新 build
npm run build

# 零停机重启
pm2 reload nvwaskills
```

### 备份数据库

```bash
# 手动备份
mkdir -p /root/backup
mysqldump -unvwa -p'你的应用密码' nvwaskills | gzip > /root/backup/nvwa-$(date +%F).sql.gz

# 自动备份（每日 3:00）
crontab -e
# 加一行：
# 0 3 * * * mysqldump -unvwa -p'你的应用密码' nvwaskills | gzip > /root/backup/nvwa-$(date +\%F).sql.gz && find /root/backup -name "nvwa-*.sql.gz" -mtime +14 -delete
```

### 恢复数据库

```bash
gunzip < /root/backup/nvwa-2026-04-23.sql.gz | mysql -unvwa -p nvwaskills
```

---

## 🐛 常见问题

### Q1. `npm ci` 卡住或超时

换源 + 重试：

```bash
npm config set registry https://registry.npmmirror.com
rm -rf node_modules package-lock.json
npm install --no-audit --no-fund
```

### Q2. `npm run build` OOM（内存溢出）

加 swap（见 Step 7）+ 限制内存：

```bash
NODE_OPTIONS="--max-old-space-size=1800" npm run build
```

### Q3. Claude API 调用 `ECONNRESET` / 超时

**大陆 ECS 直连会超时。**确认 `.env` 里：

```
ANTHROPIC_BASE_URL="https://4sapi.com"
```

测试代理是否能通：

```bash
curl -I https://4sapi.com/v1/messages
# 应该返回 HTTP 状态码（哪怕是 401）而不是超时
```

### Q4. `Prisma: Environment variable not found: DATABASE_URL`

Prisma CLI 只读 `.env`：

```bash
cp .env.local .env   # 如果只创建了 .env.local
```

### Q5. 访问 `http://IP/` 返回 502 Bad Gateway

Next.js 没跑起来。检查：

```bash
pm2 status               # nvwaskills 是否 online？
pm2 logs nvwaskills      # 看错误原因
curl http://127.0.0.1:3000/    # 内部是否通
```

### Q6. 群聊响应中断 / 只流出一半

Nginx buffering 未关。检查 `/etc/nginx/conf.d/nvwaskills.conf` 里是否有：

```
proxy_buffering off;
```

改完 `nginx -t && systemctl reload nginx`。

### Q7. PM2 重启后数据没了

**MySQL 数据不会因 PM2 重启丢失**。如果真的丢了，可能是 MySQL 数据目录权限问题，查：

```bash
systemctl status mysql
journalctl -u mysql --since today
```

### Q8. 内存占用高

`pm2 restart nvwaskills` 后观察一段时间。Next.js 稳定后约占 200-400MB。如果持续增长，更新到最新代码（本项目已设 `max_memory_restart: '1G'`）。

### Q9. 阿里云安全组已开 80 但还是访问不到

三处都要检查：

1. **阿里云安全组**：入方向 80/443 允许 0.0.0.0/0
2. **ECS 内部 iptables/ufw**：`ufw status`，如启用须 `ufw allow 80/tcp`
3. **Nginx 运行状态**：`systemctl status nginx`

---

## 📞 问题排查一键诊断

把这条命令贴到服务器，一次输出所有关键状态：

```bash
echo "=== Node 版本 ===" && node -v
echo "=== PM2 状态 ===" && pm2 status
echo "=== Nginx 状态 ===" && systemctl is-active nginx
echo "=== MySQL 状态 ===" && systemctl is-active mysql
echo "=== 3000 端口 ===" && lsof -i :3000 | head -3
echo "=== Next.js 内部响应 ===" && curl -s -o /dev/null -w "HTTP %{http_code}\n" http://127.0.0.1:3000/
echo "=== Nginx 响应 ===" && curl -s -o /dev/null -w "HTTP %{http_code}\n" http://127.0.0.1/
echo "=== DB 连接 ===" && mysql -unvwa -p'你的密码' -e "SELECT COUNT(*) AS experts FROM nvwaskills.Expert;"
echo "=== Claude API 可达 ===" && curl -s -o /dev/null -w "HTTP %{http_code}\n" https://4sapi.com/
echo "=== 最近 PM2 日志 ===" && pm2 logs nvwaskills --lines 20 --nostream
```

---

## 📎 项目结构速览

```
nvwaskills/
├── prisma/
│   ├── schema.prisma          # 数据库 schema
│   └── seed.ts                # 14 位默认专家种子数据
├── src/
│   ├── app/
│   │   ├── page.tsx           # 首页
│   │   ├── experts/           # 专家世界
│   │   ├── create/            # 克隆专家
│   │   ├── plaza/             # 问题广场 + 详情
│   │   ├── me/                # 个人中心
│   │   └── api/               # SSE 流式 API
│   ├── lib/                   # 工具函数、Prompt 模板
│   └── components/            # UI 组件
├── ecosystem.config.js        # PM2 配置
├── Dockerfile                 # Docker 镜像定义
├── docker-compose.yml         # Docker Compose 编排
├── deploy.sh                  # 一键部署脚本
├── package.json
├── .env                       # ⚠️ 不提交，自己创建
└── .env.local                 # ⚠️ 不提交，自己创建
```

---

## 🎁 附：一键部署脚本（可选）

如果你不想手动跑那么多步骤，项目自带 `deploy.sh`：

```bash
cd /root/nvwaskills
chmod +x deploy.sh
./deploy.sh
```

脚本会自动：
1. 检查 Node / MySQL / PM2 是否装好
2. 装依赖
3. 初始化 DB + seed
4. 构建 + PM2 启动

---

## 📝 部署信息记录（自己填）

| 项 | 值 |
|---|---|
| ECS 公网 IP | |
| 域名 | |
| MySQL 密码 | （务必保存） |
| Claude API Key | （务必保存） |
| 应用访问地址 | |
| 部署日期 | |

---

🎉 **部署完成！现在去 `http://你的IP/` 邀请乔布斯、马斯克、张雪峰来一场群聊吧！**
