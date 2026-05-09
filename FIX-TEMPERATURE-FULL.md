# 🔧 Fix: Temperature 兼容性修复（完整代码覆盖版）

> **用途**：解决 Claude Opus 4.x 不支持 `temperature` 参数导致的 `400` 错误
>
> **错误示例**：
> ```
> 400 {"error":{"type":"<nil>","message":"`temperature` is deprecated for this model."}}
> ```

## 📦 修改方式

**直接用下面的完整代码覆盖对应文件即可。** 不需要手动 diff。

涉及 **5 个文件**：

| # | 文件路径 | 行数 |
|---|---|---|
| 1 | `src/lib/claude.ts` | 48 |
| 2 | `src/app/api/clone/route.ts` | 280 |
| 3 | `src/app/api/answer/route.ts` | 124 |
| 4 | `src/app/api/chat/route.ts` | 131 |
| 5 | `src/app/api/group-chat/route.ts` | 282 |

---

## 1️⃣ `src/lib/claude.ts`

**全量覆盖，完整内容：**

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
  // 未来扩展示例：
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

---

## 2️⃣ `src/app/api/clone/route.ts`

**全量覆盖，完整内容：**

```ts
import { NextRequest } from "next/server";
import { anthropic, CLAUDE_MODEL, supportsTemperature } from "@/lib/claude";
import { prisma } from "@/lib/prisma";
import {
  CLONE_STAGES_META,
  researchPrompt,
  modelsPrompt,
  dnaPrompt,
  metaPrompt,
  compilePrompt,
} from "@/lib/prompts";
import { slugify } from "@/lib/utils";
import { nanoid } from "nanoid";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * 多步骤流式克隆：
 *   1. meta: 基础元信息（avatar / 分类 / tagline）
 *   2. research: 调研
 *   3. models: 提炼心智模型
 *   4. dna: 表达DNA
 *   5. compile: 合成 SKILL + 入库
 *
 * 返回 Server-Sent Events 流:
 *   event: stage | token | stage-done | complete | error
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const name = String(body.name ?? "").trim();
  const hint = String(body.hint ?? "").trim();
  const categorySlugInput = String(body.categorySlug ?? "").trim();

  if (!name) {
    return new Response(JSON.stringify({ error: "name required" }), {
      status: 400,
    });
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    return new Response(
      JSON.stringify({ error: "ANTHROPIC_API_KEY 未配置" }),
      { status: 500 }
    );
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: any) => {
        controller.enqueue(
          encoder.encode(
            `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
          )
        );
      };

      try {
        // ========== 步骤 0: meta ==========
        send("stage", {
          stage: "meta",
          label: "识别人物",
          emoji: "🎯",
          description: "识别基础信息与分类",
        });
        const metaP = metaPrompt(name);
        const metaRes = await anthropic.messages.create({
          model: CLAUDE_MODEL,
          max_tokens: 600,
          system: metaP.system,
          messages: [{ role: "user", content: metaP.user }],
          ...(supportsTemperature() ? { temperature: 0.3 } : {}),
        });
        const metaText =
          metaRes.content[0]?.type === "text"
            ? metaRes.content[0].text
            : "";
        const metaJson = extractJson(metaText) ?? {};
        send("stage-done", { stage: "meta", result: metaJson });

        // ========== 步骤 1: research ==========
        send("stage", {
          stage: "research",
          label: "调研人物",
          emoji: "🔍",
          description: "收集著作、访谈、公开观点",
        });
        let researchContent = "";
        const rP = researchPrompt(name, hint);
        const rStream = anthropic.messages.stream({
          model: CLAUDE_MODEL,
          max_tokens: 4096,
          system: rP.system,
          messages: [{ role: "user", content: rP.user }],
        });
        for await (const chunk of rStream) {
          if (
            chunk.type === "content_block_delta" &&
            chunk.delta.type === "text_delta"
          ) {
            researchContent += chunk.delta.text;
            send("token", { stage: "research", text: chunk.delta.text });
          }
        }
        send("stage-done", { stage: "research", result: researchContent });

        // ========== 步骤 2: models ==========
        send("stage", {
          stage: "models",
          label: "提炼心智模型",
          emoji: "🧠",
          description: "抽取认知框架与决策启发式",
        });
        let modelsText = "";
        const mP = modelsPrompt(name, researchContent);
        const mStream = anthropic.messages.stream({
          model: CLAUDE_MODEL,
          max_tokens: 3000,
          system: mP.system,
          messages: [{ role: "user", content: mP.user }],
        });
        for await (const chunk of mStream) {
          if (
            chunk.type === "content_block_delta" &&
            chunk.delta.type === "text_delta"
          ) {
            modelsText += chunk.delta.text;
            send("token", { stage: "models", text: chunk.delta.text });
          }
        }
        const modelsJson = extractJson(modelsText) ?? {
          mentalModels: [],
          heuristics: [],
        };
        send("stage-done", { stage: "models", result: modelsJson });

        // ========== 步骤 3: dna ==========
        send("stage", {
          stage: "dna",
          label: "表达DNA分析",
          emoji: "🎙️",
          description: "分析语气、用词、节奏与诚实边界",
        });
        let dnaText = "";
        const dP = dnaPrompt(name, researchContent);
        const dStream = anthropic.messages.stream({
          model: CLAUDE_MODEL,
          max_tokens: 2000,
          system: dP.system,
          messages: [{ role: "user", content: dP.user }],
        });
        for await (const chunk of dStream) {
          if (
            chunk.type === "content_block_delta" &&
            chunk.delta.type === "text_delta"
          ) {
            dnaText += chunk.delta.text;
            send("token", { stage: "dna", text: chunk.delta.text });
          }
        }
        const dnaJson = extractJson(dnaText) ?? {
          expressionDna: {
            tone: "",
            vocabulary: [],
            structure: "",
          },
          honestLimits: [],
        };
        send("stage-done", { stage: "dna", result: dnaJson });

        // ========== 步骤 4: compile + save ==========
        send("stage", {
          stage: "compile",
          label: "合成SKILL",
          emoji: "✨",
          description: "整合所有成果，入库你的专家",
        });

        const finalCategorySlug =
          categorySlugInput || metaJson.categorySlug || "philosophy";
        const category = await prisma.expertCategory.findFirst({
          where: { slug: finalCategorySlug },
        });
        const fallbackCategory =
          category ??
          (await prisma.expertCategory.findFirst({ orderBy: { sortOrder: "asc" } }));
        if (!fallbackCategory) {
          throw new Error("没有任何分类，请先运行 seed");
        }

        const skillContent = compilePrompt(
          name,
          metaJson.nameEn,
          metaJson.tagline ?? "",
          metaJson.domain ?? "",
          modelsJson.mentalModels ?? [],
          modelsJson.heuristics ?? [],
          dnaJson.expressionDna ?? {
            tone: "",
            vocabulary: [],
            structure: "",
          },
          dnaJson.honestLimits ?? []
        );

        // 唯一 slug
        let baseSlug = slugify(metaJson.nameEn || name) || "expert";
        let finalSlug = baseSlug;
        let i = 1;
        while (
          await prisma.expert.findUnique({ where: { slug: finalSlug } })
        ) {
          finalSlug = `${baseSlug}-${nanoid(4)}`;
          if (i++ > 5) break;
        }

        const expert = await prisma.expert.create({
          data: {
            slug: finalSlug,
            name,
            nameEn: metaJson.nameEn || null,
            avatar: metaJson.avatar || "🧑",
            tagline: metaJson.tagline || "",
            domain: metaJson.domain || "",
            skillContent,
            mentalModels: modelsJson.mentalModels,
            heuristics: modelsJson.heuristics,
            expressionDna: dnaJson.expressionDna,
            honestLimits: dnaJson.honestLimits,
            categoryId: fallbackCategory.id,
            isOfficial: false,
            isPublic: true,
            status: "READY",
          },
          include: { category: true },
        });

        send("stage-done", {
          stage: "compile",
          result: { expertId: expert.id, slug: expert.slug },
        });
        send("complete", { expert });
        controller.close();
      } catch (err: any) {
        console.error("[clone] error:", err);
        send("error", { message: err?.message ?? String(err) });
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

function extractJson(text: string): any | null {
  // 先尝试 ```json ... ```
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const raw = fence ? fence[1] : text;
  try {
    return JSON.parse(raw.trim());
  } catch {
    // 尝试找最外层 {}
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start !== -1 && end !== -1 && end > start) {
      try {
        return JSON.parse(raw.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}
```

---

## 3️⃣ `src/app/api/answer/route.ts`

**全量覆盖，完整内容：**

```ts
import { NextRequest } from "next/server";
import { anthropic, CLAUDE_MODEL, supportsTemperature } from "@/lib/claude";
import { prisma } from "@/lib/prisma";
import { answerSystemPrompt } from "@/lib/prompts";

export const runtime = "nodejs";
export const maxDuration = 120;

/**
 * POST /api/answer
 *   body: { questionId, expertId }
 *
 * 流式 SSE:
 *   event: token     -- 回答增量文字
 *   event: complete  -- 回答完成, 入库
 *   event: error
 */
export async function POST(req: NextRequest) {
  const body = await req.json();
  const questionId = String(body.questionId ?? "");
  const expertId = String(body.expertId ?? "");

  if (!questionId || !expertId) {
    return new Response(
      JSON.stringify({ error: "questionId and expertId required" }),
      { status: 400 }
    );
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    return new Response(
      JSON.stringify({ error: "ANTHROPIC_API_KEY 未配置" }),
      { status: 500 }
    );
  }

  const [q, e] = await Promise.all([
    prisma.question.findUnique({ where: { id: questionId } }),
    prisma.expert.findUnique({ where: { id: expertId } }),
  ]);
  if (!q || !e) {
    return new Response(JSON.stringify({ error: "not found" }), {
      status: 404,
    });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: any) => {
        controller.enqueue(
          encoder.encode(
            `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
          )
        );
      };

      try {
        const userMsg = `# 用户问题\n\n**标题**: ${q.title}\n\n**正文**:\n${q.content}\n\n---\n\n请以你的视角，运用你的心智模型给出回答。`;
        const sys = answerSystemPrompt(
          { name: e.name, skillContent: e.skillContent },
          "zhihu"
        );

        let fullText = "";
        const cStream = anthropic.messages.stream({
          model: CLAUDE_MODEL,
          max_tokens: 4096,
          system: sys,
          messages: [{ role: "user", content: userMsg }],
          ...(supportsTemperature() ? { temperature: 0.8 } : {}),
        });

        for await (const chunk of cStream) {
          if (
            chunk.type === "content_block_delta" &&
            chunk.delta.type === "text_delta"
          ) {
            fullText += chunk.delta.text;
            send("token", { text: chunk.delta.text });
          }
        }

        const answer = await prisma.answer.create({
          data: {
            questionId: q.id,
            expertId: e.id,
            content: fullText,
          },
          include: { expert: true },
        });

        await prisma.$transaction([
          prisma.question.update({
            where: { id: q.id },
            data: { answerCount: { increment: 1 } },
          }),
          prisma.expert.update({
            where: { id: e.id },
            data: { usageCount: { increment: 1 } },
          }),
          prisma.invitation.updateMany({
            where: { questionId: q.id, expertId: e.id },
            data: { status: "ANSWERED" },
          }),
        ]);

        send("complete", { answer });
        controller.close();
      } catch (err: any) {
        console.error("[answer] error:", err);
        send("error", { message: err?.message ?? String(err) });
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
```

---

## 4️⃣ `src/app/api/chat/route.ts`

**全量覆盖，完整内容：**

```ts
import { NextRequest } from "next/server";
import { anthropic, CLAUDE_MODEL, supportsTemperature } from "@/lib/claude";
import { prisma } from "@/lib/prisma";
import { answerSystemPrompt } from "@/lib/prompts";

export const runtime = "nodejs";
export const maxDuration = 120;

/**
 * 聊天模式：流式多轮对话
 * POST /api/chat
 *   body:
 *     { expertId, questionId?, sessionId?, messages: [{role, content}], userMessage }
 *
 * 如果 sessionId 存在则追加消息；否则创建新 session
 */
export async function POST(req: NextRequest) {
  const body = await req.json();
  const expertId = String(body.expertId ?? "");
  const questionId = body.questionId ? String(body.questionId) : undefined;
  let sessionId = body.sessionId ? String(body.sessionId) : undefined;
  const userMessage = String(body.userMessage ?? "").trim();
  const history: Array<{ role: "user" | "assistant"; content: string }> =
    Array.isArray(body.history) ? body.history : [];

  if (!expertId || !userMessage) {
    return new Response(JSON.stringify({ error: "expertId + userMessage required" }), {
      status: 400,
    });
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    return new Response(JSON.stringify({ error: "ANTHROPIC_API_KEY 未配置" }), {
      status: 500,
    });
  }

  const expert = await prisma.expert.findUnique({ where: { id: expertId } });
  if (!expert) {
    return new Response(JSON.stringify({ error: "expert not found" }), {
      status: 404,
    });
  }

  // 创建或复用 session
  if (!sessionId) {
    const newSession = await prisma.chatSession.create({
      data: {
        expertId: expert.id,
        questionId,
        title: userMessage.substring(0, 60),
      },
    });
    sessionId = newSession.id;
  }

  // 存用户消息
  await prisma.chatMessage.create({
    data: { sessionId: sessionId!, role: "USER", content: userMessage },
  });

  const sys = answerSystemPrompt(
    { name: expert.name, skillContent: expert.skillContent },
    "chat"
  );

  const messages = [
    ...history,
    { role: "user" as const, content: userMessage },
  ];

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: any) => {
        controller.enqueue(
          encoder.encode(
            `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
          )
        );
      };
      send("session", { sessionId });

      try {
        let fullText = "";
        const cStream = anthropic.messages.stream({
          model: CLAUDE_MODEL,
          max_tokens: 2048,
          system: sys,
          messages,
          ...(supportsTemperature() ? { temperature: 0.85 } : {}),
        });
        for await (const chunk of cStream) {
          if (
            chunk.type === "content_block_delta" &&
            chunk.delta.type === "text_delta"
          ) {
            fullText += chunk.delta.text;
            send("token", { text: chunk.delta.text });
          }
        }

        await prisma.chatMessage.create({
          data: {
            sessionId: sessionId!,
            role: "ASSISTANT",
            content: fullText,
          },
        });
        await prisma.expert.update({
          where: { id: expert.id },
          data: { usageCount: { increment: 1 } },
        });

        send("complete", { text: fullText });
        controller.close();
      } catch (err: any) {
        console.error("[chat] error:", err);
        send("error", { message: err?.message ?? String(err) });
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
```

---

## 5️⃣ `src/app/api/group-chat/route.ts`

**全量覆盖，完整内容：**

```ts
import { NextRequest } from "next/server";
import { anthropic, CLAUDE_MODEL, supportsTemperature } from "@/lib/claude";
import { prisma } from "@/lib/prisma";
import {
  groupChatSystemPrompt,
  type GroupChatTurn,
} from "@/lib/group-chat-prompt";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * 群聊模式：多专家在同一流里依次发言
 *
 * POST /api/group-chat
 *   body:
 *     {
 *       questionId?: string,
 *       sessionId?: string,
 *       userMessage: string,
 *       expertIds: string[]  // 按邀请顺序
 *     }
 *
 * SSE 事件:
 *   session     { sessionId }
 *   turn        { expertId, expertName, expertAvatar, position, total }
 *   token       { expertId, text }
 *   turn-done   { expertId, fullText }
 *   complete    {}
 *   error       { message }
 */
export async function POST(req: NextRequest) {
  const body = await req.json();
  const questionId = body.questionId ? String(body.questionId) : undefined;
  let sessionId = body.sessionId ? String(body.sessionId) : undefined;
  const userMessage = String(body.userMessage ?? "").trim();
  const expertIds: string[] = Array.isArray(body.expertIds)
    ? body.expertIds.map(String)
    : [];

  if (!userMessage) {
    return new Response(JSON.stringify({ error: "userMessage required" }), {
      status: 400,
    });
  }
  if (expertIds.length === 0) {
    return new Response(JSON.stringify({ error: "expertIds required" }), {
      status: 400,
    });
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    return new Response(
      JSON.stringify({ error: "ANTHROPIC_API_KEY 未配置" }),
      { status: 500 }
    );
  }

  // 拉取全部专家（按 expertIds 顺序）
  const expertMap = new Map(
    (
      await prisma.expert.findMany({
        where: { id: { in: expertIds } },
      })
    ).map((e) => [e.id, e])
  );
  const experts = expertIds
    .map((id) => expertMap.get(id))
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  if (experts.length === 0) {
    return new Response(JSON.stringify({ error: "no valid experts" }), {
      status: 400,
    });
  }

  // 创建 / 复用 session
  if (!sessionId) {
    const s = await prisma.chatSession.create({
      data: {
        expertId: experts[0].id,
        expertIds: expertIds,
        questionId,
        title: userMessage.substring(0, 60),
      },
    });
    sessionId = s.id;
  }

  // 存用户消息
  await prisma.chatMessage.create({
    data: {
      sessionId: sessionId!,
      role: "USER",
      content: userMessage,
    },
  });

  // 读历史消息（构建本轮之前所有 turns）
  const priorMessages = await prisma.chatMessage.findMany({
    where: { sessionId: sessionId! },
    orderBy: { createdAt: "asc" },
  });

  // 构建 conversation messages（user/assistant 交替）供 Claude
  // 历史中所有非本轮 assistant 消息合并成一条 assistant 内容，便于维持上下文
  // 简化：直接按时间顺序排列，assistant 消息前缀注明专家名
  const baseConversation: Array<{
    role: "user" | "assistant";
    content: string;
  }> = [];
  for (const m of priorMessages) {
    if (m.role === "USER") {
      baseConversation.push({ role: "user", content: m.content });
    } else if (m.role === "ASSISTANT") {
      // 非本轮的 assistant 消息，尝试找到 expert 名字
      const expName = m.expertId
        ? expertMap.get(m.expertId)?.name ?? "某专家"
        : "某专家";
      baseConversation.push({
        role: "assistant",
        content: `[${expName}]：${m.content}`,
      });
    }
  }

  // 注意 baseConversation 已经包含刚才存入的 user 消息
  // 保证最后一条是 user（Claude API 要求）
  // 如果最后一条是 assistant，Claude 会当成多轮；我们就让最后是 user 即可

  // 合并相邻同角色消息（Anthropic API 不允许同角色连续）
  const messages: Array<{ role: "user" | "assistant"; content: string }> = [];
  for (const m of baseConversation) {
    const last = messages[messages.length - 1];
    if (last && last.role === m.role) {
      last.content += "\n\n" + m.content;
    } else {
      messages.push({ ...m });
    }
  }

  // 如果首条是 assistant，前面插一个 user 占位
  if (messages.length > 0 && messages[0].role === "assistant") {
    messages.unshift({ role: "user", content: "（对话开始）" });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(
          encoder.encode(
            `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
          )
        );
      };
      send("session", { sessionId });

      const previousTurnsThisRound: GroupChatTurn[] = [];

      try {
        for (let i = 0; i < experts.length; i++) {
          const expert = experts[i];
          send("turn", {
            expertId: expert.id,
            expertName: expert.name,
            expertAvatar: expert.avatar,
            position: i + 1,
            total: experts.length,
          });

          const sys = groupChatSystemPrompt(
            {
              name: expert.name,
              avatar: expert.avatar,
              skillContent: expert.skillContent,
            },
            {
              allExperts: experts.map((e) => ({
                name: e.name,
                avatar: e.avatar,
              })),
              myPosition: i + 1,
              isFirst: i === 0,
              previousTurnsThisRound: previousTurnsThisRound.slice(),
            }
          );

          // 对本轮前面已经说过的专家，作为 assistant 消息追加到当前 expert 的 conversation
          // 方式：在 messages 基础上 append 本轮已发生的 assistant turns
          const currentMessages: typeof messages = messages.map((m) => ({
            ...m,
          }));
          // 把本轮前面专家的发言拼成一条 assistant 消息（加前缀）追加
          if (previousTurnsThisRound.length > 0) {
            const priorRoundText = previousTurnsThisRound
              .map((t) => `${t.expertName}说：\n${t.text}`)
              .join("\n\n——\n\n");
            const last = currentMessages[currentMessages.length - 1];
            if (last && last.role === "assistant") {
              last.content += "\n\n" + priorRoundText;
            } else {
              currentMessages.push({
                role: "assistant",
                content: priorRoundText,
              });
            }
          }

          // 最终必须以 user 结尾（Claude 规则）。我们主动 append 一个 meta user 消息
          // 告诉模型 "现在轮到 X 说"
          currentMessages.push({
            role: "user",
            content: `（群主：现在请 ${expert.name} 说。记住：极简短、口语、可以分段、不要 markdown、不要报家门）`,
          });

          let fullText = "";
          const cStream = anthropic.messages.stream({
            model: CLAUDE_MODEL,
            max_tokens: 700,
            system: sys,
            messages: currentMessages,
            ...(supportsTemperature() ? { temperature: 0.9 } : {}),
          });

          for await (const chunk of cStream) {
            if (
              chunk.type === "content_block_delta" &&
              chunk.delta.type === "text_delta"
            ) {
              fullText += chunk.delta.text;
              send("token", {
                expertId: expert.id,
                text: chunk.delta.text,
              });
            }
          }

          // 存库
          await prisma.chatMessage.create({
            data: {
              sessionId: sessionId!,
              role: "ASSISTANT",
              content: fullText,
              expertId: expert.id,
            },
          });
          await prisma.expert.update({
            where: { id: expert.id },
            data: { usageCount: { increment: 1 } },
          });

          send("turn-done", {
            expertId: expert.id,
            fullText,
          });

          previousTurnsThisRound.push({
            expertName: expert.name,
            expertAvatar: expert.avatar,
            text: fullText,
          });
        }

        send("complete", { sessionId });
        controller.close();
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error("[group-chat] error:", err);
        send("error", { message: msg });
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
```

---

## ✅ 覆盖完成后的验证

### 1. 类型检查

```bash
npx tsc --noEmit
# 应该输出 exit 0，无错误
```

### 2. 全局搜索确认（可选）

```bash
grep -rn "temperature:" src/
```

**期望**：只看到 **5 处** 条件展开形式，不应再有裸的 `temperature: 0.X,`。

### 3. 用 Opus 模型测试

在 `.env` 和 `.env.local` 里：
```
CLAUDE_MODEL="claude-opus-4-xxx"   # 或你实际的 Opus model ID
```

重启应用后触发一次群聊或克隆，应**不再出现** `400 temperature is deprecated` 错误。

### 4. 切回 Sonnet 回归测试

```
CLAUDE_MODEL="claude-sonnet-4-5-20250929"
```

功能应**完全不受影响**——`supportsTemperature()` 返回 `true`，`temperature` 正常传入。

---

## 🚀 部署命令

```bash
# 服务器上
cd /root/nvwaskills

# 重新构建
npm run build

# 零停机重启
pm2 reload nvwaskills

# 验证
pm2 status
pm2 logs nvwaskills --lines 30
```

---

## 📎 改动说明（给研发的 notes）

### 核心逻辑

所有 Claude API 调用（`anthropic.messages.create` / `anthropic.messages.stream`）里的 `temperature` 参数都改成**条件展开**：

```ts
// 改前（硬编码）
{
  model: CLAUDE_MODEL,
  max_tokens: 4096,
  temperature: 0.8,   // ← Opus 4 会报 400
  system: sys,
  messages: [...],
}

// 改后（按模型动态跳过）
{
  model: CLAUDE_MODEL,
  max_tokens: 4096,
  system: sys,
  messages: [...],
  ...(supportsTemperature() ? { temperature: 0.8 } : {}),
}
```

### 扩展黑名单

如果将来还有其他模型也拒绝 temperature，只需在 `src/lib/claude.ts` 的 `supportsTemperature` 函数里增加一行：

```ts
export function supportsTemperature(model: string = CLAUDE_MODEL): boolean {
  if (/opus-4/i.test(model)) return false;
  if (/opus-5/i.test(model)) return false;   // ← 比如这样
  return true;
}
```

### 零 schema / 依赖变化

- 没改任何 Prisma schema
- 没新增 npm 依赖
- 没改环境变量

全部改动只在 TypeScript 代码层。
