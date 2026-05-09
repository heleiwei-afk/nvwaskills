import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const boardSlug = searchParams.get("board");
  const sort = searchParams.get("sort") ?? "hot";
  const search = searchParams.get("q")?.trim();
  const limit = Math.min(Number(searchParams.get("limit") ?? "30"), 100);

  const where: any = {};
  if (boardSlug && boardSlug !== "all") {
    where.board = { slug: boardSlug };
  }
  if (search) {
    where.OR = [
      { title: { contains: search } },
      { content: { contains: search } },
    ];
  }

  const questions = await prisma.question.findMany({
    where,
    include: {
      board: true,
      tags: { include: { tag: true } },
      author: { select: { id: true, username: true, nickname: true } },
      _count: { select: { answers: true, invitations: true } },
      invitations: {
        take: 5,
        include: { expert: { select: { id: true, name: true, avatar: true, slug: true } } },
      },
    },
    orderBy:
      sort === "new"
        ? { createdAt: "desc" }
        : [{ likeCount: "desc" }, { viewCount: "desc" }, { createdAt: "desc" }],
    take: limit,
  });

  return NextResponse.json({ questions });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const title = String(body.title ?? "").trim();
  const content = String(body.content ?? "").trim();
  const mode = body.mode === "CHAT" ? "CHAT" : "ZHIHU";
  const boardSlug = body.boardSlug as string | undefined;
  const newBoardName = body.newBoardName as string | undefined;
  const tagNames: string[] = Array.isArray(body.tags) ? body.tags : [];
  const expertIds: string[] = Array.isArray(body.expertIds) ? body.expertIds : [];

  if (!title) {
    return NextResponse.json({ error: "title required" }, { status: 400 });
  }
  if (!content) {
    return NextResponse.json({ error: "content required" }, { status: 400 });
  }

  // 解析 board
  let boardId: string | undefined;
  if (boardSlug && boardSlug !== "new") {
    const b = await prisma.board.findUnique({ where: { slug: boardSlug } });
    if (b) boardId = b.id;
  }
  if (!boardId && newBoardName) {
    const slug = newBoardName
      .toLowerCase()
      .replace(/[^\w\u4e00-\u9fa5]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .substring(0, 60) || `custom-${Date.now()}`;
    const existing = await prisma.board.findUnique({ where: { slug } });
    if (existing) boardId = existing.id;
    else {
      const b = await prisma.board.create({
        data: { slug, name: newBoardName.trim(), isOfficial: false },
      });
      boardId = b.id;
    }
  }

  // 解析 tags
  const tagIds: string[] = [];
  for (const raw of tagNames) {
    const name = String(raw).trim();
    if (!name) continue;
    const existing = await prisma.tag.findUnique({ where: { name } });
    if (existing) tagIds.push(existing.id);
    else {
      const t = await prisma.tag.create({ data: { name } });
      tagIds.push(t.id);
    }
  }

  const q = await prisma.question.create({
    data: {
      title,
      content,
      mode,
      boardId,
      tags: {
        create: tagIds.map((id) => ({ tagId: id })),
      },
      invitations: {
        create: expertIds.map((id) => ({ expertId: id })),
      },
    },
    include: {
      board: true,
      tags: { include: { tag: true } },
      invitations: { include: { expert: true } },
    },
  });

  return NextResponse.json({ question: q });
}
