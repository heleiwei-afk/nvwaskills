# 🧬 女娲智库 · NvwaSkills

> **蒸馏任何人的思维方式，让乔布斯、马斯克、张雪峰为你打工。**

[![Next.js](https://img.shields.io/badge/Next.js-14-black?logo=next.js)](https://nextjs.org/)
[![Claude](https://img.shields.io/badge/Claude-API-orange?logo=anthropic)](https://anthropic.com/)
[![MySQL](https://img.shields.io/badge/MySQL-8-blue?logo=mysql)](https://mysql.com/)
[![License](https://img.shields.io/badge/License-MIT-green)](./LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](https://github.com/heleiwei-afk/nvwaskills/pulls)

---

## 这是什么？

**女娲智库**把 [女娲.skill](https://github.com/alchaincyf/nuwa-skill) 的方法论变成了一个**可上线的 Web 产品**。

核心能力：
- 输入一个名字 → AI 自动完成 4 步调研/提炼/DNA/合成 → 生成一个**可调用的虚拟专家**
- 邀请多位专家**在同一个群里辩论**你的问题，互相支持、反对、引用
- 14 位内置专家开箱即用，也可以克隆任何你想要的人

---

## ✨ 核心功能

### 🧙 克隆任何人

输入"雷军"→ 选分类 → 5 阶段流式进度（调研→心智模型→表达DNA→合成）→ 入库可用

### 💬 群聊模式（亮点）

多位专家在同一个聊天流里**按顺序发言**：
- 后面的专家能看到前面人说了什么
- 可以支持（"乔布斯说的 focus 我同意"）
- 可以反对（"马斯克这个我不买账"）
- 口语化、短消息、像微信群聊天

### 📝 知乎模式

每位专家独立给出 400-1200 字的结构化长回答，引用心智模型和真实案例。

### 🏛️ 14 位内置专家

| 分类 | 专家 |
|---|---|
| 🚀 商业 | 马斯克、Paul Graham、张一鸣、任正非 |
| 🤖 科技 | Karpathy、Ilya Sutskever |
| 🍎 产品 | 乔布斯 |
| 💰 投资 | 查理·芒格 |
| 🧘 哲学 | 纳瓦尔、塔勒布 |
| 🎓 教育 | 张雪峰 |
| 🎬 内容 | MrBeast |
| ⚖️ 权力 | 特朗普 |
| ⚛️ 科学 | 费曼 |

每位专家的 SKILL 包含：**3-5 个心智模型 + 5-8 条决策启发式 + 表达 DNA + 诚实边界**

### 📱 移动端适配

底部 5 Tab 导航、响应式布局、手机上也能流畅使用。

---

## 🚀 快速开始（3 步）

### 前置要求

- Node.js 20+
- MySQL 8+
- Claude API Key（[申请](https://console.anthropic.com/) 或兼容代理）

### 安装

```bash
git clone https://github.com/heleiwei-afk/nvwaskills.git
cd nvwaskills
npm install
```

### 配置

```bash
cp .env.example .env
cp .env.example .env.local
# 编辑 .env，填入你的 DATABASE_URL 和 ANTHROPIC_API_KEY
```

### 初始化 & 启动

```bash
# 建表 + 导入 14 位默认专家
npx prisma generate
npx prisma db push
npm run db:seed

# 启动
npm run dev
```

打开 http://localhost:3000 🎉

---

## 🏗️ 技术架构

```
浏览器 → Nginx (HTTPS) → Next.js 14 (SSR + API Routes)
                              ├── Prisma → MySQL 8
                              └── Claude API (SSE 流式)
```

| 层 | 技术 |
|---|---|
| 前端 | Next.js 14 App Router · React 18 · Tailwind CSS · Radix UI |
| 后端 | Next.js Route Handlers · Server-Sent Events (SSE) |
| 数据库 | MySQL 8 · Prisma ORM |
| AI | Anthropic Claude API（支持自定义 Base URL / 代理） |
| 部署 | PM2 / Docker Compose / Vercel |

---

## 📁 项目结构

```
src/
├── app/
│   ├── page.tsx                # 首页（热门专家/问题/今日聊聊）
│   ├── experts/                # 专家世界（列表 + 详情）
│   ├── create/                 # 克隆新专家（多步骤流式）
│   ├── plaza/                  # 问题广场 + 群聊/知乎模式
│   ├── chat/                   # 快捷单聊
│   ├── me/                     # 个人中心
│   └── api/
│       ├── clone/              # 🔥 5阶段流式克隆
│       ├── group-chat/         # 🔥 群聊（多专家串行SSE）
│       ├── answer/             # 知乎模式回答
│       └── ...
├── lib/
│   ├── claude.ts               # Anthropic SDK 封装
│   ├── prompts.ts              # Prompt 工程
│   ├── group-chat-prompt.ts    # 群聊专用 Prompt
│   └── default-experts.ts      # 14位专家 SKILL 数据
└── components/                 # UI 组件库
```

---

## 🧠 克隆原理

仿 [女娲.skill](https://github.com/alchaincyf/nuwa-skill) 的 6-Agent pipeline，Web 端简化为 **5 步流式 LLM 调用**：

```
识别人物 → 深度调研 → 提炼心智模型 → 表达DNA分析 → 合成SKILL入库
   ↓ SSE        ↓ SSE         ↓ SSE           ↓ SSE
   前端实时展示每步产出（流式 token）
```

心智模型筛选三重验证：
1. 跨 2+ 领域出现过（不是随口一说）
2. 能推断此人对新问题的立场（有预测力）
3. 不是所有聪明人都会这么想（有排他性）

---

## 🌐 部署

详见 [DEPLOY-ALIYUN.md](./DEPLOY-ALIYUN.md)（阿里云 ECS 专用，11 步从 0 到上线）

也支持：
- Docker Compose 一键部署
- Vercel + 云 MySQL
- 任何 Linux 服务器 + PM2

---

## 🤝 贡献

欢迎 PR！特别欢迎：
- 新增默认专家（提交 SKILL 数据到 `src/lib/default-experts.ts`）
- UI/UX 优化
- 新功能（多专家辩论模式、导出对话、专家头像生成...）

---

## 📜 致谢

- [女娲.skill](https://github.com/alchaincyf/nuwa-skill) — 核心方法论来源
- [张雪峰.skill](https://github.com/alchaincyf/zhangxuefeng-skill) — 教育领域专家数据
- [Anthropic Claude](https://anthropic.com/) — AI 引擎

---

## 📄 License

MIT

---

<a name="english"></a>

## 🌍 English

### What is NvwaSkills?

**NvwaSkills** distills anyone's mental models into callable AI experts. Based on the [Nuwa Skill](https://github.com/alchaincyf/nuwa-skill) methodology, it turns the "skill file" concept into a full-stack web product.

### Key Features

- **Clone Anyone**: Input a name → 4-step streaming pipeline (research → mental models → expression DNA → compile) → usable expert
- **Group Chat Mode**: Multiple experts debate in one chat stream, responding to each other's points
- **14 Built-in Experts**: Steve Jobs, Elon Musk, Charlie Munger, Feynman, Naval, Paul Graham, Zhang Xuefeng, and more
- **Two Answer Modes**: Zhihu-style (structured long answers) or Chat-style (casual group discussion)
- **Mobile-first**: Responsive design with bottom tab navigation

### Tech Stack

Next.js 14 · MySQL 8 · Prisma · Anthropic Claude API · Tailwind CSS · Server-Sent Events

### Quick Start

```bash
git clone https://github.com/heleiwei-afk/nvwaskills.git
cd nvwaskills
cp .env.example .env
# Fill in DATABASE_URL and ANTHROPIC_API_KEY
npm install && npx prisma db push && npm run db:seed && npm run dev
```

Visit http://localhost:3000

---

<p align="center">
  <sub>🧬 蒸馏任何人的思维 · Distill anyone's mind</sub>
</p>
