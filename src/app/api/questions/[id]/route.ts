import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const q = await prisma.question.findUnique({
    where: { id: params.id },
    include: {
      board: true,
      tags: { include: { tag: true } },
      author: { select: { id: true, username: true, nickname: true } },
      invitations: {
        include: {
          expert: {
            include: { category: true },
          },
        },
      },
      answers: {
        include: { expert: true },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!q) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // 增加 view
  await prisma.question.update({
    where: { id: q.id },
    data: { viewCount: { increment: 1 } },
  });

  return NextResponse.json({ question: q });
}
