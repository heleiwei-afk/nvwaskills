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
