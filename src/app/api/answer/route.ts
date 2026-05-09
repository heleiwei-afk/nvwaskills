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
