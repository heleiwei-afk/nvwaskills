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
