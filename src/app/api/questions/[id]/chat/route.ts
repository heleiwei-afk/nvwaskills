import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/**
 * 读取某个问题下最近一个群聊 session 的完整消息
 * GET /api/questions/[id]/chat
 * 返回 { sessionId, messages: [{id, role, content, expertId, expertName, expertAvatar}] }
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const questionId = params.id;

  const session = await prisma.chatSession.findFirst({
    where: { questionId },
    orderBy: { createdAt: "desc" },
  });

  if (!session) {
    return NextResponse.json({ sessionId: null, messages: [] });
  }

  const rawMessages = await prisma.chatMessage.findMany({
    where: { sessionId: session.id },
    orderBy: { createdAt: "asc" },
  });

  // 批量查专家信息
  const expertIds = Array.from(
    new Set(rawMessages.map((m) => m.expertId).filter((x): x is string => !!x))
  );
  const experts =
    expertIds.length > 0
      ? await prisma.expert.findMany({
          where: { id: { in: expertIds } },
          select: { id: true, name: true, avatar: true, slug: true },
        })
      : [];
  const expertMap = new Map(experts.map((e) => [e.id, e]));

  const messages = rawMessages.map((m) => {
    const ex = m.expertId ? expertMap.get(m.expertId) : undefined;
    return {
      id: m.id,
      role: m.role, // "USER" | "ASSISTANT" | "SYSTEM"
      content: m.content,
      expertId: m.expertId,
      expertName: ex?.name ?? null,
      expertAvatar: ex?.avatar ?? null,
      expertSlug: ex?.slug ?? null,
      createdAt: m.createdAt,
    };
  });

  return NextResponse.json({
    sessionId: session.id,
    messages,
  });
}
