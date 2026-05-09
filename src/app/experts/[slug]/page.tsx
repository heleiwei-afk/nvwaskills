import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Markdown } from "@/components/ui/markdown";
import {
  ArrowLeft,
  MessageSquare,
  BookOpen,
  Lightbulb,
  Quote,
  AlertCircle,
} from "lucide-react";
import { formatRelativeTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

async function getExpert(slug: string) {
  return prisma.expert.findUnique({
    where: { slug },
    include: {
      category: true,
      creator: { select: { id: true, nickname: true, username: true } },
      _count: { select: { answers: true, invitations: true } },
    },
  });
}

export default async function ExpertDetailPage({
  params,
}: {
  params: { slug: string };
}) {
  const expert = await getExpert(params.slug);
  if (!expert) notFound();

  const mentalModels = (expert.mentalModels as any[]) || [];
  const heuristics = (expert.heuristics as string[]) || [];
  const dna = (expert.expressionDna as any) || {};
  const limits = (expert.honestLimits as string[]) || [];

  return (
    <div className="container py-6 max-w-4xl">
      <Link
        href="/experts"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary mb-4"
      >
        <ArrowLeft className="h-4 w-4" /> 返回专家列表
      </Link>

      {/* Hero */}
      <Card className="overflow-hidden">
        <div className="gradient-primary text-white p-6 md:p-8">
          <div className="flex items-start gap-4">
            <div className="text-6xl md:text-7xl">
              {expert.avatar || "🧑"}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <h1 className="text-2xl md:text-3xl font-bold">
                  {expert.name}
                </h1>
                {expert.isOfficial && (
                  <Badge className="bg-white/20 text-white border-white/30">
                    ⭐ 官方专家
                  </Badge>
                )}
              </div>
              {expert.nameEn && (
                <div className="text-white/70 text-sm">{expert.nameEn}</div>
              )}
              {expert.tagline && (
                <p className="mt-3 text-white/90 text-sm md:text-base leading-relaxed italic">
                  "{expert.tagline}"
                </p>
              )}
              <div className="flex items-center gap-2 mt-3 flex-wrap text-xs">
                <Badge className="bg-white/15 text-white border-white/20">
                  {expert.category.icon} {expert.category.name}
                </Badge>
                {expert.domain && (
                  <Badge className="bg-white/15 text-white border-white/20">
                    {expert.domain}
                  </Badge>
                )}
                <span className="text-white/70">
                  🔥 被邀请 {expert.usageCount} 次
                </span>
              </div>
            </div>
          </div>
          <div className="mt-6 flex gap-2 flex-wrap">
            <Link href={`/plaza/new?expertId=${expert.id}`}>
              <Button className="bg-white text-primary hover:bg-white/90">
                <MessageSquare className="h-4 w-4" />
                邀请 TA 答题
              </Button>
            </Link>
            <Link href={`/chat?expertId=${expert.id}`}>
              <Button
                variant="outline"
                className="border-white/40 text-white hover:bg-white/10"
              >
                💬 直接聊天
              </Button>
            </Link>
          </div>
        </div>
      </Card>

      {/* 心智模型 */}
      {mentalModels.length > 0 && (
        <section className="mt-6">
          <h2 className="text-lg font-bold mb-3 flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-primary" />
            心智模型 · 怎么想
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {mentalModels.map((m: any, i: number) => (
              <Card key={i}>
                <CardContent className="p-4">
                  <div className="flex items-start gap-2">
                    <Badge variant="secondary" className="flex-shrink-0 mt-0.5">
                      #{i + 1}
                    </Badge>
                    <div>
                      <div className="font-semibold mb-1">{m.name}</div>
                      <p className="text-sm text-muted-foreground leading-relaxed">
                        {m.description}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* 决策启发式 */}
      {heuristics.length > 0 && (
        <section className="mt-6">
          <h2 className="text-lg font-bold mb-3 flex items-center gap-2">
            <Lightbulb className="h-5 w-5 text-amber-500" />
            决策启发式 · 怎么判断
          </h2>
          <Card>
            <CardContent className="p-0 divide-y divide-border">
              {heuristics.map((h, i) => (
                <div key={i} className="flex gap-3 p-4">
                  <span className="text-primary font-bold flex-shrink-0">
                    {i + 1}.
                  </span>
                  <span className="text-sm leading-relaxed">{h}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </section>
      )}

      {/* 表达DNA */}
      {(dna.tone || dna.vocabulary || dna.structure) && (
        <section className="mt-6">
          <h2 className="text-lg font-bold mb-3 flex items-center gap-2">
            <Quote className="h-5 w-5 text-pink-500" />
            表达DNA · 怎么说
          </h2>
          <Card>
            <CardContent className="p-5 space-y-3">
              {dna.tone && (
                <div>
                  <div className="text-xs text-muted-foreground mb-1">语气</div>
                  <div className="text-sm">{dna.tone}</div>
                </div>
              )}
              {Array.isArray(dna.vocabulary) && dna.vocabulary.length > 0 && (
                <div>
                  <div className="text-xs text-muted-foreground mb-1">
                    常用词
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {dna.vocabulary.map((v: string, i: number) => (
                      <Badge key={i} variant="ghost">
                        {v}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
              {dna.structure && (
                <div>
                  <div className="text-xs text-muted-foreground mb-1">结构</div>
                  <div className="text-sm">{dna.structure}</div>
                </div>
              )}
            </CardContent>
          </Card>
        </section>
      )}

      {/* 诚实边界 */}
      {limits.length > 0 && (
        <section className="mt-6">
          <h2 className="text-lg font-bold mb-3 flex items-center gap-2">
            <AlertCircle className="h-5 w-5 text-orange-500" />
            诚实边界 · 做不到什么
          </h2>
          <Card className="border-orange-200 bg-orange-50/50 dark:bg-orange-500/5 dark:border-orange-500/20">
            <CardContent className="p-5">
              <ul className="space-y-2 text-sm">
                {limits.map((l, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="text-orange-500 flex-shrink-0">•</span>
                    <span>{l}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </section>
      )}

      {/* 元信息 */}
      <section className="mt-6 text-xs text-muted-foreground">
        {expert.creator ? (
          <>
            由{" "}
            <span className="text-foreground">
              {expert.creator.nickname || expert.creator.username}
            </span>{" "}
            克隆 · {formatRelativeTime(expert.createdAt)}
          </>
        ) : (
          <>
            官方内置专家 · {formatRelativeTime(expert.createdAt)} · 被邀请{" "}
            {expert.usageCount} 次 · 贡献回答 {expert._count.answers} 条
          </>
        )}
      </section>
    </div>
  );
}
