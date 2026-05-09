import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  User,
  Wand2,
  MessageSquare,
  Plus,
  Sparkles,
} from "lucide-react";
import { formatRelativeTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

async function getData() {
  try {
    // MVP 版本暂不做登录，展示最近创建的专家和最近的问题
    const [myExperts, myQuestions, stats] = await Promise.all([
      prisma.expert.findMany({
        where: { isOfficial: false },
        orderBy: { createdAt: "desc" },
        take: 12,
        include: { category: true },
      }),
      prisma.question.findMany({
        orderBy: { createdAt: "desc" },
        take: 10,
        include: {
          board: true,
          _count: { select: { answers: true } },
        },
      }),
      Promise.all([
        prisma.expert.count(),
        prisma.question.count(),
        prisma.answer.count(),
      ]).then(([experts, questions, answers]) => ({
        experts,
        questions,
        answers,
      })),
    ]);
    return { myExperts, myQuestions, stats };
  } catch (e) {
    return {
      myExperts: [],
      myQuestions: [],
      stats: { experts: 0, questions: 0, answers: 0 },
    };
  }
}

export default async function MePage() {
  const { myExperts, myQuestions, stats } = await getData();

  return (
    <div className="container py-6 max-w-4xl">
      {/* 个人信息卡 */}
      <Card className="overflow-hidden">
        <div className="gradient-primary text-white p-6 md:p-8">
          <div className="flex items-center gap-4">
            <div className="h-16 w-16 rounded-full bg-white/20 flex items-center justify-center text-3xl">
              🌸
            </div>
            <div>
              <h1 className="text-2xl font-bold">访客</h1>
              <p className="text-white/80 text-sm mt-0.5">
                欢迎来到女娲智库 · 蒸馏任何人的思维
              </p>
            </div>
          </div>
          <div className="mt-6 grid grid-cols-3 gap-4 text-center">
            <div>
              <div className="text-2xl font-bold">{stats.experts}</div>
              <div className="text-xs text-white/70">专家</div>
            </div>
            <div>
              <div className="text-2xl font-bold">{stats.questions}</div>
              <div className="text-xs text-white/70">问题</div>
            </div>
            <div>
              <div className="text-2xl font-bold">{stats.answers}</div>
              <div className="text-xs text-white/70">回答</div>
            </div>
          </div>
        </div>
      </Card>

      {/* 快捷入口 */}
      <div className="grid grid-cols-2 gap-3 mt-4">
        <Link href="/create">
          <Card className="hover:shadow-md hover:border-primary/40 transition">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg gradient-primary text-white flex items-center justify-center">
                <Wand2 className="h-5 w-5" />
              </div>
              <div>
                <div className="font-semibold">克隆专家</div>
                <div className="text-xs text-muted-foreground">
                  蒸馏任何人的思维
                </div>
              </div>
            </CardContent>
          </Card>
        </Link>
        <Link href="/plaza/new">
          <Card className="hover:shadow-md hover:border-primary/40 transition">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-blue-500 text-white flex items-center justify-center">
                <MessageSquare className="h-5 w-5" />
              </div>
              <div>
                <div className="font-semibold">提个问题</div>
                <div className="text-xs text-muted-foreground">
                  邀请专家答题
                </div>
              </div>
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* 我的专家（社区新建） */}
      <section className="mt-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-bold flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            社区新建的专家
          </h2>
          <Link
            href="/experts"
            className="text-sm text-muted-foreground hover:text-primary"
          >
            查看全部 →
          </Link>
        </div>
        {myExperts.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center">
              <User className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
              <p className="text-sm text-muted-foreground mb-3">
                还没有人克隆过自定义专家
              </p>
              <Link href="/create">
                <Button size="sm" variant="gradient">
                  <Plus className="h-4 w-4" />
                  做第一个
                </Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
            {myExperts.map((e) => (
              <Link key={e.id} href={`/experts/${e.slug}`}>
                <Card className="hover:shadow-md hover:border-primary/40 transition">
                  <CardContent className="p-3 flex items-center gap-2">
                    <span className="text-2xl">{e.avatar}</span>
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-sm line-clamp-1">
                        {e.name}
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        {formatRelativeTime(e.createdAt)}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* 最近问题 */}
      <section className="mt-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-bold flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-blue-500" />
            最新问题
          </h2>
          <Link
            href="/plaza"
            className="text-sm text-muted-foreground hover:text-primary"
          >
            查看全部 →
          </Link>
        </div>
        {myQuestions.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center">
              <MessageSquare className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
              <p className="text-sm text-muted-foreground mb-3">
                还没有问题
              </p>
              <Link href="/plaza/new">
                <Button size="sm" variant="gradient">
                  <Plus className="h-4 w-4" />
                  提第一个
                </Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="p-0 divide-y">
              {myQuestions.map((q) => (
                <Link
                  key={q.id}
                  href={`/plaza/${q.id}`}
                  className="flex items-center justify-between p-3 hover:bg-accent/5 transition"
                >
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-sm line-clamp-1">
                      {q.title}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {q.board ? `${q.board.icon} ${q.board.name} · ` : ""}
                      {q._count.answers} 回答 · {formatRelativeTime(q.createdAt)}
                    </div>
                  </div>
                  <Badge
                    variant={q.mode === "CHAT" ? "default" : "secondary"}
                    className="text-[10px] flex-shrink-0 ml-2"
                  >
                    {q.mode === "CHAT" ? "💬" : "📝"}
                  </Badge>
                </Link>
              ))}
            </CardContent>
          </Card>
        )}
      </section>
    </div>
  );
}
