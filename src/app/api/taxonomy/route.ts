import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const [categories, boards] = await Promise.all([
    prisma.expertCategory.findMany({
      orderBy: { sortOrder: "asc" },
      include: { _count: { select: { experts: true } } },
    }),
    prisma.board.findMany({
      orderBy: [{ isOfficial: "desc" }, { sortOrder: "asc" }],
      include: { _count: { select: { questions: true } } },
    }),
  ]);
  return NextResponse.json({ categories, boards });
}
