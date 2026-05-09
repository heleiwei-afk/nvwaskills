import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Sparkles,
  Flame,
  MessageCircle,
  ArrowRight,
  Wand2,
  MessageSquarePlus,
} from "lucide-react";
import { formatRelativeTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

async function getHomeData() {
  try {
    const [hotExperts, hotQuestions, todayChats] = await Promise.all([
      prisma.expert.findMany({
        where: { status: "READY", isPublic: true },
        orderBy: [{ usageCount: "desc" }, { isOfficial: "desc" }],
        take: 8,
        include: { category: true },
      }),
      prisma.question.findMany({
        orderBy: [
          { likeCount: "desc" },
          { viewCount: "desc" },
          { createdAt: "desc" },
        ],
        take: 6,
        include: {
          board: true,
          _count: { select: { answers: true } },
          invitations: {
            take: 3,
            include: {
              expert: {
                select: { id: true, name: true, avatar: true, slug: true },
              },
            },
          },
        },
      }),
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
    return { hotExperts, hotQuestions, todayChats };
  } catch (e) {
    console.error("home data error", e);
    return { hotExperts: [], hotQuestions: [], todayChats: [] };
  }
}

export default async function HomePage() {
  const { hotExperts, hotQuestions, todayChats } = await getHomeData();

  return (
    <div className="container py-6 space-y-8 max-w-5xl">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl gradient-primary text-white px-6 py-10 md:px-10 md:py-14">
        <div className="absolute top-0 right-0 text-9xl opacity-10 select-none pointer-events-none">
          🧬
        </div>
        <div className="relative space-y-4 max-w-xl">
          <Badge className="bg-white/20 text-white border-white/30 backdrop-blur">
            <Sparkles className="h-3 w-3 mr-1" /> Powered by 女娲 Skills
          </Badge>
          <h1 className="text-3xl md:text-4xl font-bold leading-tight">
            蒸馏任何人的思维方式
            <br />
            <span className="opacity-80">为你打工。</span>
          </h1>
          <p className="text-white/80 text-sm md:text-base">
            输入一个名字，女娲自动完成调研、提炼、合成——乔布斯、马斯克、芒格、费曼、张雪峰，都可以成为你的虚拟专家。
          </p>
          <div className="flex gap-2 flex-wrap pt-2">
            <Link href="/create">
              <Button
                size="lg"
                className="bg-white text-primary hover:bg-white/90 shadow-sm"
              >
                <Wand2 className="h-5 w-5" />
                克隆一个专家
              </Button>
            </Link>
            <Link href="/plaza/new">
              <Button
                size="lg"
                className="bg-white/15 border border-white/50 text-white hover:bg-white/25 backdrop-blur-sm"
              >
                <MessageSquarePlus className="h-5 w-5" />
                我要提问
              </Button>
            </Link>
            <Link href="/plaza">
              <Button
                size="lg"
                variant="outline"
                className="bg-transparent border-white/60 text-white hover:bg-white/15 hover:text-white"
              >
                逛问题广场
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* 热门专家 */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold flex items-center gap-2">
            <Flame className="h-5 w-5 text-orange-500" />
            热门专家
          </h2>
          <Link
            href="/experts"
            className="text-sm text-muted-foreground hover:text-primary flex items-center gap-1"
          >
            查看全部 <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
          {hotExperts.map((e) => (
            <Link key={e.id} href={`/experts/${e.slug}`}>
              <Card className="hover:shadow-md hover:border-primary/40 transition-all h-full">
                <CardContent className="p-4 space-y-2">
                  <div className="text-4xl">{e.avatar || "🧑"}</div>
                  <div>
                    <div className="font-semibold line-clamp-1">{e.name}</div>
                    <div className="text-xs text-muted-foreground line-clamp-1">
                      {e.domain || e.category.name}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 flex-wrap">
                    {e.isOfficial && (
                      <Badge variant="secondary" className="text-[10px] h-5">
                        官方
                      </Badge>
                    )}
                    <Badge variant="ghost" className="text-[10px] h-5">
                      {e.category.icon} {e.category.name}
                    </Badge>
                  </div>
                  {e.tagline && (
                    <p className="text-xs text-muted-foreground line-clamp-2">
                      {e.tagline}
                    </p>
                  )}
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
        {hotExperts.length === 0 && (
          <EmptyTip text="还没有专家。请先配置数据库并运行 npm run db:push && npm run db:seed" />
        )}
      </section>

      {/* 热门问题 */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold flex items-center gap-2">
            <MessageCircle className="h-5 w-5 text-blue-500" />
            热门问题
          </h2>
          <Link
            href="/plaza"
            className="text-sm text-muted-foreground hover:text-primary flex items-center gap-1"
          >
            查看全部 <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4">
          {hotQuestions.map((q) => (
            <Link key={q.id} href={`/plaza/${q.id}`}>
              <Card className="hover:shadow-md hover:border-primary/40 transition-all h-full">
                <CardContent className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold line-clamp-2 leading-snug">
                      {q.title}
                    </h3>
                    {q.board && (
                      <Badge variant="ghost" className="flex-shrink-0 text-[10px]">
                        {q.board.icon} {q.board.name}
                      </Badge>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground line-clamp-2">
                    {q.content}
                  </p>
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1">
                      {q.invitations.slice(0, 3).map((inv) => (
                        <span
                          key={inv.id}
                          className="text-lg"
                          title={inv.expert.name}
                        >
                          {inv.expert.avatar || "🧑"}
                        </span>
                      ))}
                    </div>
                    <div className="text-muted-foreground">
                      {q._count.answers} 回答 · {formatRelativeTime(q.createdAt)}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
        {hotQuestions.length === 0 && (
          <EmptyTip text="还没有问题。去问题广场提第一个问题吧！" />
        )}
      </section>

      {/* 今日聊一聊 */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold flex items-center gap-2">
            <span className="text-xl">💬</span>
            今日大家聊一聊
          </h2>
          <Link
            href="/plaza"
            className="text-sm text-muted-foreground hover:text-primary flex items-center gap-1"
          >
            更多 <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
        <Card>
          <CardContent className="divide-y divide-border p-0">
            {todayChats.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                今天还没有新话题，来开第一个吧
                <br />
                <Link
                  href="/plaza/new"
                  className="text-primary hover:underline mt-2 inline-block"
                >
                  + 提问
                </Link>
              </div>
            ) : (
              todayChats.map((q) => (
                <Link
                  key={q.id}
                  href={`/plaza/${q.id}`}
                  className="flex items-center justify-between p-4 hover:bg-accent/5 transition"
                >
                  <div className="flex-1 min-w-0">
                    <div className="font-medium line-clamp-1">{q.title}</div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {q.board && `${q.board.icon} ${q.board.name} · `}
                      {q._count.answers} 回答 ·{" "}
                      {formatRelativeTime(q.createdAt)}
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-muted-foreground flex-shrink-0 ml-3" />
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

function EmptyTip({ text }: { text: string }) {
  return (
    <div className="text-center py-10 text-sm text-muted-foreground border border-dashed rounded-xl">
      {text}
    </div>
  );
}
