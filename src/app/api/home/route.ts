import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const [hotExperts, hotQuestions, todayChats] = await Promise.all([
    prisma.expert.findMany({
      where: { status: "READY", isPublic: true },
      orderBy: [{ usageCount: "desc" }, { isOfficial: "desc" }],
      take: 8,
      include: { category: true },
    }),
    prisma.question.findMany({
      orderBy: [{ likeCount: "desc" }, { viewCount: "desc" }, { createdAt: "desc" }],
      take: 6,
      include: {
        board: true,
        _count: { select: { answers: true, invitations: true } },
        invitations: {
          take: 3,
          include: {
            expert: { select: { id: true, name: true, avatar: true, slug: true } },
          },
        },
      },
    }),
    // 今日大家聊一聊：最近 24h 的新问题
    prisma.question.findMany({
      where: {
        createdAt: { gte: new Date(Date.now() - 24 * 3600 * 1000) },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
      include: {
        board: true,
        _count: { select: { answers: true } },
      },
    }),
  ]);

  return NextResponse.json({ hotExperts, hotQuestions, todayChats });
}
