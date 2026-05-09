import { NextRequest } from "next/server";
import { anthropic, CLAUDE_MODEL, supportsTemperature } from "@/lib/claude";
import { prisma } from "@/lib/prisma";
import {
  CLONE_STAGES_META,
  researchPrompt,
  modelsPrompt,
  dnaPrompt,
  metaPrompt,
  compilePrompt,
} from "@/lib/prompts";
import { slugify } from "@/lib/utils";
import { nanoid } from "nanoid";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * 多步骤流式克隆：
 *   1. meta: 基础元信息（avatar / 分类 / tagline）
 *   2. research: 调研
 *   3. models: 提炼心智模型
 *   4. dna: 表达DNA
 *   5. compile: 合成 SKILL + 入库
 *
 * 返回 Server-Sent Events 流:
 *   event: stage | token | stage-done | complete | error
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const name = String(body.name ?? "").trim();
  const hint = String(body.hint ?? "").trim();
  const categorySlugInput = String(body.categorySlug ?? "").trim();

  if (!name) {
    return new Response(JSON.stringify({ error: "name required" }), {
      status: 400,
    });
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    return new Response(
      JSON.stringify({ error: "ANTHROPIC_API_KEY 未配置" }),
      { status: 500 }
    );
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
        // ========== 步骤 0: meta ==========
        send("stage", {
          stage: "meta",
          label: "识别人物",
          emoji: "🎯",
          description: "识别基础信息与分类",
        });
        const metaP = metaPrompt(name);
        const metaRes = await anthropic.messages.create({
          model: CLAUDE_MODEL,
          max_tokens: 600,
          system: metaP.system,
          messages: [{ role: "user", content: metaP.user }],
          ...(supportsTemperature() ? { temperature: 0.3 } : {}),
        });
        const metaText =
          metaRes.content[0]?.type === "text"
            ? metaRes.content[0].text
            : "";
        const metaJson = extractJson(metaText) ?? {};
        send("stage-done", { stage: "meta", result: metaJson });

        // ========== 步骤 1: research ==========
        send("stage", {
          stage: "research",
          label: "调研人物",
          emoji: "🔍",
          description: "收集著作、访谈、公开观点",
        });
        let researchContent = "";
        const rP = researchPrompt(name, hint);
        const rStream = anthropic.messages.stream({
          model: CLAUDE_MODEL,
          max_tokens: 4096,
          system: rP.system,
          messages: [{ role: "user", content: rP.user }],
        });
        for await (const chunk of rStream) {
          if (
            chunk.type === "content_block_delta" &&
            chunk.delta.type === "text_delta"
          ) {
            researchContent += chunk.delta.text;
            send("token", { stage: "research", text: chunk.delta.text });
          }
        }
        send("stage-done", { stage: "research", result: researchContent });

        // ========== 步骤 2: models ==========
        send("stage", {
          stage: "models",
          label: "提炼心智模型",
          emoji: "🧠",
          description: "抽取认知框架与决策启发式",
        });
        let modelsText = "";
        const mP = modelsPrompt(name, researchContent);
        const mStream = anthropic.messages.stream({
          model: CLAUDE_MODEL,
          max_tokens: 3000,
          system: mP.system,
          messages: [{ role: "user", content: mP.user }],
        });
        for await (const chunk of mStream) {
          if (
            chunk.type === "content_block_delta" &&
            chunk.delta.type === "text_delta"
          ) {
            modelsText += chunk.delta.text;
            send("token", { stage: "models", text: chunk.delta.text });
          }
        }
        const modelsJson = extractJson(modelsText) ?? {
          mentalModels: [],
          heuristics: [],
        };
        send("stage-done", { stage: "models", result: modelsJson });

        // ========== 步骤 3: dna ==========
        send("stage", {
          stage: "dna",
          label: "表达DNA分析",
          emoji: "🎙️",
          description: "分析语气、用词、节奏与诚实边界",
        });
        let dnaText = "";
        const dP = dnaPrompt(name, researchContent);
        const dStream = anthropic.messages.stream({
          model: CLAUDE_MODEL,
          max_tokens: 2000,
          system: dP.system,
          messages: [{ role: "user", content: dP.user }],
        });
        for await (const chunk of dStream) {
          if (
            chunk.type === "content_block_delta" &&
            chunk.delta.type === "text_delta"
          ) {
            dnaText += chunk.delta.text;
            send("token", { stage: "dna", text: chunk.delta.text });
          }
        }
        const dnaJson = extractJson(dnaText) ?? {
          expressionDna: {
            tone: "",
            vocabulary: [],
            structure: "",
          },
          honestLimits: [],
        };
        send("stage-done", { stage: "dna", result: dnaJson });

        // ========== 步骤 4: compile + save ==========
        send("stage", {
          stage: "compile",
          label: "合成SKILL",
          emoji: "✨",
          description: "整合所有成果，入库你的专家",
        });

        const finalCategorySlug =
          categorySlugInput || metaJson.categorySlug || "philosophy";
        const category = await prisma.expertCategory.findFirst({
          where: { slug: finalCategorySlug },
        });
        const fallbackCategory =
          category ??
          (await prisma.expertCategory.findFirst({ orderBy: { sortOrder: "asc" } }));
        if (!fallbackCategory) {
          throw new Error("没有任何分类，请先运行 seed");
        }

        const skillContent = compilePrompt(
          name,
          metaJson.nameEn,
          metaJson.tagline ?? "",
          metaJson.domain ?? "",
          modelsJson.mentalModels ?? [],
          modelsJson.heuristics ?? [],
          dnaJson.expressionDna ?? {
            tone: "",
            vocabulary: [],
            structure: "",
          },
          dnaJson.honestLimits ?? []
        );

        // 唯一 slug
        let baseSlug = slugify(metaJson.nameEn || name) || "expert";
        let finalSlug = baseSlug;
        let i = 1;
        while (
          await prisma.expert.findUnique({ where: { slug: finalSlug } })
        ) {
          finalSlug = `${baseSlug}-${nanoid(4)}`;
          if (i++ > 5) break;
        }

        const expert = await prisma.expert.create({
          data: {
            slug: finalSlug,
            name,
            nameEn: metaJson.nameEn || null,
            avatar: metaJson.avatar || "🧑",
            tagline: metaJson.tagline || "",
            domain: metaJson.domain || "",
            skillContent,
            mentalModels: modelsJson.mentalModels,
            heuristics: modelsJson.heuristics,
            expressionDna: dnaJson.expressionDna,
            honestLimits: dnaJson.honestLimits,
            categoryId: fallbackCategory.id,
            isOfficial: false,
            isPublic: true,
            status: "READY",
          },
          include: { category: true },
        });

        send("stage-done", {
          stage: "compile",
          result: { expertId: expert.id, slug: expert.slug },
        });
        send("complete", { expert });
        controller.close();
      } catch (err: any) {
        console.error("[clone] error:", err);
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

function extractJson(text: string): any | null {
  // 先尝试 ```json ... ```
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const raw = fence ? fence[1] : text;
  try {
    return JSON.parse(raw.trim());
  } catch {
    // 尝试找最外层 {}
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start !== -1 && end !== -1 && end > start) {
      try {
        return JSON.parse(raw.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}
