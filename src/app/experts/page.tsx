"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Search, Plus, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

type Expert = {
  id: string;
  slug: string;
  name: string;
  nameEn?: string | null;
  avatar?: string | null;
  tagline?: string | null;
  domain?: string | null;
  isOfficial: boolean;
  usageCount: number;
  category: { id: string; name: string; slug: string; icon?: string | null };
};

type Category = {
  id: string;
  name: string;
  slug: string;
  icon?: string | null;
  _count: { experts: number };
};

export default function ExpertsPage() {
  const [experts, setExperts] = useState<Expert[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/taxonomy")
      .then((r) => r.json())
      .then((d) => setCategories(d.categories || []));
  }, []);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (category !== "all") params.set("category", category);
    if (search) params.set("q", search);
    fetch(`/api/experts?${params.toString()}`)
      .then((r) => r.json())
      .then((d) => {
        setExperts(d.experts || []);
        setLoading(false);
      });
  }, [category, search]);

  return (
    <div className="container py-6 max-w-5xl">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-2xl font-bold">专家世界</h1>
          <p className="text-sm text-muted-foreground mt-1">
            挑选合适的虚拟专家，邀请他们回答你的问题
          </p>
        </div>
        <Link href="/create">
          <Button variant="gradient" className="flex-shrink-0">
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">克隆新专家</span>
          </Button>
        </Link>
      </div>

      {/* 搜索 */}
      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          className="pl-9"
          placeholder="搜索专家名字、领域……"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {/* 分类 */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-2 mb-4 -mx-4 px-4">
        <CategoryPill
          active={category === "all"}
          onClick={() => setCategory("all")}
          label="全部"
          icon="🎯"
          count={experts.length}
        />
        {categories.map((c) => (
          <CategoryPill
            key={c.id}
            active={category === c.slug}
            onClick={() => setCategory(c.slug)}
            label={c.name}
            icon={c.icon || "📁"}
            count={c._count.experts}
          />
        ))}
      </div>

      {/* 专家列表 */}
      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Card key={i} className="animate-pulse-soft">
              <CardContent className="p-4 space-y-2 h-36" />
            </Card>
          ))}
        </div>
      ) : experts.length === 0 ? (
        <div className="text-center py-16 border border-dashed rounded-xl text-sm text-muted-foreground">
          <Sparkles className="h-8 w-8 mx-auto mb-2 opacity-50" />
          还没有匹配的专家
          <div className="mt-3">
            <Link href="/create">
              <Button variant="outline" size="sm">
                <Plus className="h-4 w-4" />
                自己克隆一个
              </Button>
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-4">
          {experts.map((e) => (
            <Link key={e.id} href={`/experts/${e.slug}`}>
              <Card className="hover:shadow-md hover:border-primary/40 transition-all h-full">
                <CardContent className="p-4 space-y-2">
                  <div className="flex items-start justify-between">
                    <div className="text-4xl">{e.avatar || "🧑"}</div>
                    {e.isOfficial && (
                      <Badge
                        variant="secondary"
                        className="text-[10px] h-5 px-1.5"
                      >
                        ⭐ 官方
                      </Badge>
                    )}
                  </div>
                  <div>
                    <div className="font-semibold leading-tight">{e.name}</div>
                    {e.nameEn && (
                      <div className="text-[11px] text-muted-foreground">
                        {e.nameEn}
                      </div>
                    )}
                  </div>
                  {e.tagline && (
                    <p className="text-xs text-muted-foreground line-clamp-2">
                      {e.tagline}
                    </p>
                  )}
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1">
                    <span>
                      {e.category.icon} {e.category.name}
                    </span>
                    <span>🔥 {e.usageCount}</span>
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

function CategoryPill({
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
      {count !== undefined && (
        <span
          className={cn(
            "text-[10px] opacity-70",
            active ? "opacity-80" : ""
          )}
        >
          {count}
        </span>
      )}
    </button>
  );
}
