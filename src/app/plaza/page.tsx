"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, Plus, MessageSquareText } from "lucide-react";
import { cn, formatRelativeTime } from "@/lib/utils";

type Board = {
  id: string;
  slug: string;
  name: string;
  icon?: string | null;
  _count: { questions: number };
};

type Question = {
  id: string;
  title: string;
  content: string;
  mode: string;
  createdAt: string;
  viewCount: number;
  answerCount: number;
  board: { name: string; icon?: string | null; slug: string } | null;
  tags: Array<{ tag: { name: string } }>;
  invitations: Array<{
    expert: { name: string; avatar?: string | null; slug: string };
  }>;
  _count: { answers: number; invitations: number };
};

export default function PlazaPage() {
  const [boards, setBoards] = useState<Board[]>([]);
  const [board, setBoard] = useState("all");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<"hot" | "new">("new");
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/taxonomy")
      .then((r) => r.json())
      .then((d) => setBoards(d.boards || []));
  }, []);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (board !== "all") params.set("board", board);
    if (search) params.set("q", search);
    params.set("sort", sort);
    fetch(`/api/questions?${params.toString()}`)
      .then((r) => r.json())
      .then((d) => {
        setQuestions(d.questions || []);
        setLoading(false);
      });
  }, [board, search, sort]);

  return (
    <div className="container py-6 max-w-4xl">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-2xl font-bold">问题广场</h1>
          <p className="text-sm text-muted-foreground mt-1">
            提出你的困惑，邀请专家回答
          </p>
        </div>
        <Link href="/plaza/new">
          <Button variant="gradient" className="flex-shrink-0">
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">发布问题</span>
          </Button>
        </Link>
      </div>

      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          className="pl-9"
          placeholder="搜索问题..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {/* 板块 */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-2 mb-3 -mx-4 px-4">
        <Pill
          active={board === "all"}
          onClick={() => setBoard("all")}
          label="全部"
          icon="🎯"
        />
        {boards.map((b) => (
          <Pill
            key={b.id}
            active={board === b.slug}
            onClick={() => setBoard(b.slug)}
            label={b.name}
            icon={b.icon || "📁"}
            count={b._count.questions}
          />
        ))}
      </div>

      {/* 排序 */}
      <div className="flex items-center gap-2 mb-4 text-sm">
        <button
          onClick={() => setSort("new")}
          className={cn(
            "px-2 py-1 rounded transition",
            sort === "new" ? "text-primary font-semibold" : "text-muted-foreground"
          )}
        >
          最新
        </button>
        <span className="text-muted-foreground">·</span>
        <button
          onClick={() => setSort("hot")}
          className={cn(
            "px-2 py-1 rounded transition",
            sort === "hot" ? "text-primary font-semibold" : "text-muted-foreground"
          )}
        >
          最热
        </button>
      </div>

      {/* 列表 */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Card key={i} className="animate-pulse-soft">
              <CardContent className="p-4 h-24" />
            </Card>
          ))}
        </div>
      ) : questions.length === 0 ? (
        <div className="text-center py-16 border border-dashed rounded-xl text-sm text-muted-foreground">
          <MessageSquareText className="h-8 w-8 mx-auto mb-2 opacity-50" />
          还没有问题
          <div className="mt-3">
            <Link href="/plaza/new">
              <Button variant="outline" size="sm">
                <Plus className="h-4 w-4" /> 提第一个问题
              </Button>
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {questions.map((q) => (
            <Link key={q.id} href={`/plaza/${q.id}`}>
              <Card className="hover:shadow-md hover:border-primary/40 transition-all">
                <CardContent className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold line-clamp-2 leading-snug">
                      {q.title}
                    </h3>
                    <div className="flex gap-1 flex-shrink-0">
                      {q.board && (
                        <Badge variant="ghost" className="text-[10px]">
                          {q.board.icon} {q.board.name}
                        </Badge>
                      )}
                      <Badge
                        variant={q.mode === "CHAT" ? "default" : "secondary"}
                        className="text-[10px]"
                      >
                        {q.mode === "CHAT" ? "💬 聊天" : "📝 知乎"}
                      </Badge>
                    </div>
                  </div>
                  <p className="text-sm text-muted-foreground line-clamp-2">
                    {q.content}
                  </p>
                  {q.tags.length > 0 && (
                    <div className="flex gap-1 flex-wrap">
                      {q.tags.slice(0, 4).map((t, i) => (
                        <Badge key={i} variant="outline" className="text-[10px]">
                          #{t.tag.name}
                        </Badge>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center justify-between text-xs pt-1">
                    <div className="flex items-center gap-1">
                      {q.invitations.slice(0, 3).map((inv, i) => (
                        <span key={i} className="text-lg" title={inv.expert.name}>
                          {inv.expert.avatar || "🧑"}
                        </span>
                      ))}
                      {q._count.invitations > 3 && (
                        <span className="text-muted-foreground">
                          +{q._count.invitations - 3}
                        </span>
                      )}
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
      )}
    </div>
  );
}

function Pill({
  active,
  onClick,
  label,
  icon,
  count,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  icon?: string;
  count?: number;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex items-center gap-1 px-3 py-1.5 rounded-full text-sm whitespace-nowrap transition-all flex-shrink-0 border",
        active
          ? "bg-primary text-primary-foreground border-primary shadow-sm"
          : "bg-background text-foreground border-input hover:border-primary/50"
      )}
    >
      <span>{icon}</span>
      <span>{label}</span>
      {count !== undefined && count > 0 && (
        <span className="text-[10px] opacity-70">{count}</span>
      )}
    </button>
  );
}
