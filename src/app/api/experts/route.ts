import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const categorySlug = searchParams.get("category");
  const search = searchParams.get("q")?.trim();
  const sort = searchParams.get("sort") ?? "hot"; // hot | new
  const limit = Math.min(Number(searchParams.get("limit") ?? "50"), 100);

  const where: any = { status: "READY", isPublic: true };
  if (categorySlug && categorySlug !== "all") {
    where.category = { slug: categorySlug };
  }
  if (search) {
    where.OR = [
      { name: { contains: search } },
      { nameEn: { contains: search } },
      { tagline: { contains: search } },
      { domain: { contains: search } },
    ];
  }

  const experts = await prisma.expert.findMany({
    where,
    include: { category: true },
    orderBy:
      sort === "new"
        ? { createdAt: "desc" }
        : [{ usageCount: "desc" }, { isOfficial: "desc" }, { createdAt: "desc" }],
    take: limit,
  });

  return NextResponse.json({ experts });
}
