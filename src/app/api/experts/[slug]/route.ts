import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(
  _req: NextRequest,
  { params }: { params: { slug: string } }
) {
  const expert = await prisma.expert.findUnique({
    where: { slug: params.slug },
    include: {
      category: true,
      creator: { select: { id: true, username: true, nickname: true } },
      _count: { select: { answers: true, invitations: true } },
    },
  });
  if (!expert) {
    return NextResponse.json({ error: "Expert not found" }, { status: 404 });
  }
  return NextResponse.json({ expert });
}
