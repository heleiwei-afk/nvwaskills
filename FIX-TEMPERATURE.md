# Fix: 兼容不支持 `temperature` 参数的 Claude 模型（如 Opus 4.7）

> **适用场景**：切换到 Claude Opus 4.x 或其他不接受 `temperature` 参数的模型时，API 返回 400 错误。
>
> **错误示例**：
> ```
> 400 {"error":{"type":"<nil>","message":"`temperature` is deprecated for this model."}}
> ```

---

## 🎯 修改目标

让代码**根据模型名动态决定是否传 `temperature`**，既支持 Opus 4.x（不传），也兼容 Sonnet/Haiku（正常传）。切模型零成本。

---

## 📋 改动总览

| # | 文件 | 改动类型 | 说明 |
|---|---|---|---|
| 1 | `src/lib/claude.ts` | 新增 helper + 改 streamClaude | 基础设施，所有路由共用 |
| 2 | `src/app/api/clone/route.ts` | 改 1 处 create 调用 | meta 阶段 |
| 3 | `src/app/api/answer/route.ts` | 改 1 处 stream 调用 | 知乎模式回答 |
| 4 | `src/app/api/chat/route.ts` | 改 1 处 stream 调用 | 单人聊天 |
| 5 | `src/app/api/group-chat/route.ts` | 改 1 处 stream 调用 | 群聊模式 |

**总计：5 个文件 × 每个约 2 处小改动（import + 调用处）**

---

## 🔧 改动 1：`src/lib/claude.ts`（新增 helper）

### 完整修改后的文件

```ts
import Anthropic from "@anthropic-ai/sdk";

export const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY ?? "",
  baseURL: process.env.ANTHROPIC_BASE_URL || undefined,
});

export const CLAUDE_MODEL =
  process.env.CLAUDE_MODEL ?? "claude-sonnet-4-5-20250929";

/**
 * 判断当前模型是否接受 `temperature` 参数
 * Claude Opus 4 及以上不再支持 temperature
 * 如果未来有新模型也拒绝 temperature，在此扩展黑名单
 */
export function supportsTemperature(model: string = CLAUDE_MODEL): boolean {
  // 匹配 claude-opus-4-xxx 以及 opus-4-xxx（第三方代理可能不带 claude- 前缀）
  if (/opus-4/i.test(model)) return false;
  // 将来扩展：
  // if (/opus-5/i.test(model)) return false;
  return true;
}

/**
 * 流式调用 Claude，返回可读流（SSE 格式）
 * temperature 仅在模型支持时才传
 */
export async function streamClaude({
  system,
  messages,
  maxTokens = 8192,
  temperature = 0.7,
}: {
  system: string;
  messages: Array<{ role: "user" | "assistant"; content: string }>;
  maxTokens?: number;
  temperature?: number;
}) {
  const stream = await anthropic.messages.stream({
    model: CLAUDE_MODEL,
    max_tokens: maxTokens,
    system,
    messages,
    ...(supportsTemperature() ? { temperature } : {}),
  });
  return stream;
}
```

### 关键变化
1. 新增 `supportsTemperature(model?)` 导出函数
2. `streamClaude` 里不再无条件传 `temperature`，改为**条件展开**

---

## 🔧 改动 2：`src/app/api/clone/route.ts`

### 修改 import（文件顶部）

**原：**
```ts
import { anthropic, CLAUDE_MODEL } from "@/lib/claude";
```

**改为：**
```ts
import { anthropic, CLAUDE_MODEL, supportsTemperature } from "@/lib/claude";
```

### 修改 meta 阶段的调用（约第 67-73 行）

**原：**
```ts
const metaRes = await anthropic.messages.create({
  model: CLAUDE_MODEL,
  max_tokens: 600,
  temperature: 0.3,
  system: metaP.system,
  messages: [{ role: "user", content: metaP.user }],
});
```

**改为：**
```ts
const metaRes = await anthropic.messages.create({
  model: CLAUDE_MODEL,
  max_tokens: 600,
  system: metaP.system,
  messages: [{ role: "user", content: metaP.user }],
  ...(supportsTemperature() ? { temperature: 0.3 } : {}),
});
```

### 说明
- `clone/route.ts` 里另外 3 个流式阶段（research / models / dna）**原本就没传** `temperature`，无需修改
- 仅需改这一处

---

## 🔧 改动 3：`src/app/api/answer/route.ts`

### 修改 import

**原：**
```ts
import { anthropic, CLAUDE_MODEL } from "@/lib/claude";
```

**改为：**
```ts
import { anthropic, CLAUDE_MODEL, supportsTemperature } from "@/lib/claude";
```

### 修改 stream 调用（约第 64-71 行）

**原：**
```ts
const cStream = anthropic.messages.stream({
  model: CLAUDE_MODEL,
  max_tokens: 4096,
  temperature: 0.8,
  system: sys,
  messages: [{ role: "user", content: userMsg }],
});
```

**改为：**
```ts
const cStream = anthropic.messages.stream({
  model: CLAUDE_MODEL,
  max_tokens: 4096,
  system: sys,
  messages: [{ role: "user", content: userMsg }],
  ...(supportsTemperature() ? { temperature: 0.8 } : {}),
});
```

---

## 🔧 改动 4：`src/app/api/chat/route.ts`

### 修改 import

**原：**
```ts
import { anthropic, CLAUDE_MODEL } from "@/lib/claude";
```

**改为：**
```ts
import { anthropic, CLAUDE_MODEL, supportsTemperature } from "@/lib/claude";
```

### 修改 stream 调用（约第 84-91 行）

**原：**
```ts
const cStream = anthropic.messages.stream({
  model: CLAUDE_MODEL,
  max_tokens: 2048,
  temperature: 0.85,
  system: sys,
  messages,
});
```

**改为：**
```ts
const cStream = anthropic.messages.stream({
  model: CLAUDE_MODEL,
  max_tokens: 2048,
  system: sys,
  messages,
  ...(supportsTemperature() ? { temperature: 0.85 } : {}),
});
```

---

## 🔧 改动 5：`src/app/api/group-chat/route.ts`

### 修改 import

**原：**
```ts
import { anthropic, CLAUDE_MODEL } from "@/lib/claude";
```

**改为：**
```ts
import { anthropic, CLAUDE_MODEL, supportsTemperature } from "@/lib/claude";
```

### 修改 stream 调用（约第 216-222 行）

**原：**
```ts
const cStream = anthropic.messages.stream({
  model: CLAUDE_MODEL,
  max_tokens: 700,
  temperature: 0.9,
  system: sys,
  messages: currentMessages,
});
```

**改为：**
```ts
const cStream = anthropic.messages.stream({
  model: CLAUDE_MODEL,
  max_tokens: 700,
  system: sys,
  messages: currentMessages,
  ...(supportsTemperature() ? { temperature: 0.9 } : {}),
});
```

---

## ✅ 改动完成检查表

改完后逐项确认：

- [ ] `src/lib/claude.ts` 新增了 `supportsTemperature` 导出函数
- [ ] `src/lib/claude.ts` 的 `streamClaude` 里 `temperature` 变成条件展开
- [ ] `src/app/api/clone/route.ts` 顶部 import 新增 `supportsTemperature`
- [ ] `src/app/api/clone/route.ts` meta 阶段的 `temperature: 0.3` 变成条件展开
- [ ] `src/app/api/answer/route.ts` 顶部 import 新增 `supportsTemperature`
- [ ] `src/app/api/answer/route.ts` 的 `temperature: 0.8` 变成条件展开
- [ ] `src/app/api/chat/route.ts` 顶部 import 新增 `supportsTemperature`
- [ ] `src/app/api/chat/route.ts` 的 `temperature: 0.85` 变成条件展开
- [ ] `src/app/api/group-chat/route.ts` 顶部 import 新增 `supportsTemperature`
- [ ] `src/app/api/group-chat/route.ts` 的 `temperature: 0.9` 变成条件展开

---

## 🧪 验证方式

### 1. TypeScript 类型检查

```bash
npx tsc --noEmit
```

**期望**：`Exit: 0`，无类型错误。

### 2. 全局搜索确认无遗漏

```bash
grep -rn "temperature:" src/
```

**期望输出**：只应看到 **5 处** `...(supportsTemperature() ? { temperature: X.X } : {})` 形式，**不应**再有裸的 `temperature: 0.X,`。

### 3. 使用 Opus 模型测试

修改 `.env` 和 `.env.local`：
```
CLAUDE_MODEL="claude-opus-4-xxx"
```

重启 dev：
```bash
pkill -f "next dev"
rm -rf .next
npm run dev
```

触发一次群聊或克隆，**期望**：
- 不再出现 `400 temperature is deprecated` 错误
- API 正常流式返回

### 4. 切回 Sonnet 回归测试

修改 `.env`：
```
CLAUDE_MODEL="claude-sonnet-4-5-20250929"
```

重启后再跑一次测试，**期望**：`supportsTemperature()` 返回 `true`，`temperature` 正常传入，功能不受影响。

---

## 📌 模型黑名单规则

当前规则：

```ts
if (/opus-4/i.test(model)) return false;
```

匹配：
- ✅ `claude-opus-4-20250514`
- ✅ `claude-opus-4-5-xxx`
- ✅ `claude-opus-4-7-xxx`
- ✅ `opus-4-7`（第三方代理可能不带 `claude-` 前缀）

### 未来新增模型

如果后续 Claude Opus 5 / 其他模型也拒绝 `temperature`，在 `supportsTemperature` 函数里添加一行即可：

```ts
export function supportsTemperature(model: string = CLAUDE_MODEL): boolean {
  if (/opus-4/i.test(model)) return false;
  if (/opus-5/i.test(model)) return false;   // ← 新增
  return true;
}
```

---

## 💡 附加说明（非本次改动，仅告知）

### 关于 JSON 稳定性

原先 `clone/route.ts` 的 meta 阶段用 `temperature: 0.3` 来让 Claude 输出**更稳定的 JSON 结构**。

切到 Opus 4 后，默认温度是 1.0（Opus 不允许我们调），输出可能偶尔格式不稳。

**当前现状**：`clone/route.ts` 已有 `extractJson()` 兜底（先匹配 ```json``` 代码块，失败后找最外层 `{}`），实战中 Opus 4 的 JSON 能力很强，失败率很低，**不阻塞上线**。

如实战中发现 meta 阶段 JSON 解析频繁失败，可考虑后续优化：
- 用另一个支持 temperature 的小模型（如 Haiku）专门处理 meta JSON
- 或改用 Anthropic 的 tool_use 结构化输出机制

---

## 🎁 总工作量估算

- **代码行数变化**：约 ±15 行
- **涉及依赖变化**：无
- **涉及 schema 变化**：无
- **涉及环境变量变化**：无
- **估计开发时间**：10-15 分钟
- **估计测试时间**：5-10 分钟
- **需要重新部署**：是（修改了 5 个 `.ts` 文件，需 `npm run build` + `pm2 reload`）

---

## 📝 部署命令（改完后）

```bash
# 服务器上
cd /root/nvwaskills

# 如果是接收新 zip
# unzip -o /root/nvwaskills-deploy.zip -d /root/nvwaskills

# 如果是 git pull
# git pull

# 重新构建
npm run build

# 零停机重启
pm2 reload nvwaskills

# 检查状态
pm2 status
pm2 logs nvwaskills --lines 30
```

---

**📧 有任何问题欢迎反馈。修完后用 Opus 模型触发一次克隆，应该就能看到问题消失。**
