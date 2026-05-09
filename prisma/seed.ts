/**
 * 数据库种子脚本：分类、板块、14位默认专家
 * 运行：npm run db:seed
 */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import {
  DEFAULT_CATEGORIES,
  DEFAULT_BOARDS,
  DEFAULT_EXPERTS,
} from "../src/lib/default-experts";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 开始 seed...");

  // 1. 系统用户（作为默认专家的 creator=null，官方专家）
  // 2. 分类
  console.log("📁 创建分类...");
  for (const cat of DEFAULT_CATEGORIES) {
    await prisma.expertCategory.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, icon: cat.icon, sortOrder: cat.sortOrder },
      create: {
        slug: cat.slug,
        name: cat.name,
        icon: cat.icon,
        sortOrder: cat.sortOrder,
      },
    });
  }

  // 3. 板块
  console.log("📋 创建板块...");
  for (const b of DEFAULT_BOARDS) {
    await prisma.board.upsert({
      where: { slug: b.slug },
      update: { name: b.name, icon: b.icon, sortOrder: b.sortOrder, isOfficial: true },
      create: {
        slug: b.slug,
        name: b.name,
        icon: b.icon,
        sortOrder: b.sortOrder,
        isOfficial: true,
      },
    });
  }

  // 4. 默认专家
  console.log("🧑‍🎓 创建 14 位默认专家...");
  for (const e of DEFAULT_EXPERTS) {
    const cat = await prisma.expertCategory.findUnique({
      where: { slug: e.categorySlug },
    });
    if (!cat) {
      console.warn(`⚠️ 分类不存在: ${e.categorySlug}`);
      continue;
    }

    await prisma.expert.upsert({
      where: { slug: e.slug },
      update: {
        name: e.name,
        nameEn: e.nameEn,
        avatar: e.avatar,
        tagline: e.tagline,
        domain: e.domain,
        skillContent: e.skillContent,
        mentalModels: e.mentalModels,
        heuristics: e.heuristics,
        expressionDna: e.expressionDna,
        honestLimits: e.honestLimits,
        categoryId: cat.id,
        isOfficial: true,
        status: "READY",
      },
      create: {
        slug: e.slug,
        name: e.name,
        nameEn: e.nameEn,
        avatar: e.avatar,
        tagline: e.tagline,
        domain: e.domain,
        skillContent: e.skillContent,
        mentalModels: e.mentalModels,
        heuristics: e.heuristics,
        expressionDna: e.expressionDna,
        honestLimits: e.honestLimits,
        categoryId: cat.id,
        isOfficial: true,
        status: "READY",
      },
    });
    console.log(`  ✓ ${e.avatar} ${e.name}`);
  }

  console.log("✅ Seed 完成！");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
