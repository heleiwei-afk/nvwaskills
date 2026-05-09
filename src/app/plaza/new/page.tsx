"use client";

import { useEffect, useState, useCallback, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, X, Loader2, Users, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

type Board = {
  id: string;
  slug: string;
  name: string;
  icon?: string | null;
  isOfficial: boolean;
};

type Expert = {
  id: string;
  slug: string;
  name: string;
  avatar?: string | null;
  category: { name: string; icon?: string | null };
};

function NewQuestionInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectExpertId = searchParams.get("expertId");

  const [boards, setBoards] = useState<Board[]>([]);
  const [experts, setExperts] = useState<Expert[]>([]);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [mode, setMode] = useState<"ZHIHU" | "CHAT">("ZHIHU");
  const [boardSlug, setBoardSlug] = useState("");
  const [newBoardName, setNewBoardName] = useState("");
  const [addingBoard, setAddingBoard] = useState(false);
  const [tagInput, setTagInput] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [selectedExpertIds, setSelectedExpertIds] = useState<string[]>(
    preselectExpertId ? [preselectExpertId] : []
  );
  const [submitting, setSubmitting] = useState(false);
  const [showExpertPicker, setShowExpertPicker] = useState(false);
  const [expertSearch, setExpertSearch] = useState("");

  useEffect(() => {
    fetch("/api/taxonomy")
      .then((r) => r.json())
      .then((d) => setBoards(d.boards || []));
    fetch("/api/experts?limit=100")
      .then((r) => r.json())
      .then((d) => setExperts(d.experts || []));
  }, []);

  const addTag = useCallback(() => {
    const t = tagInput.trim().replace(/^#/, "");
    if (t && !tags.includes(t) && tags.length < 6) {
      setTags([...tags, t]);
    }
    setTagInput("");
  }, [tagInput, tags]);

  const removeTag = (t: string) => setTags(tags.filter((x) => x !== t));

  const toggleExpert = (id: string) => {
    setSelectedExpertIds((prev) =>
      prev.includes(id)
        ? prev.filter((x) => x !== id)
        : prev.length >= 5
          ? prev
          : [...prev, id]
    );
  };

  const selectedExperts = experts.filter((e) =>
    selectedExpertIds.includes(e.id)
  );
  const filteredExperts = experts.filter(
    (e) =>
      !expertSearch ||
      e.name.includes(expertSearch) ||
      e.category.name.includes(expertSearch)
  );

  const submit = async () => {
    if (!title.trim() || !content.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          content: content.trim(),
          mode,
          boardSlug: addingBoard ? undefined : boardSlug,
          newBoardName: addingBoard ? newBoardName.trim() : undefined,
          tags,
          expertIds: selectedExpertIds,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        alert(d.error || "发布失败");
        return;
      }
      router.push(`/plaza/${d.question.id}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container py-6 max-w-3xl">
      <Link
        href="/plaza"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary mb-4"
      >
        <ArrowLeft className="h-4 w-4" /> 返回广场
      </Link>

      <h1 className="text-2xl font-bold mb-5">发布一个问题</h1>

      <Card>
        <CardContent className="p-5 md:p-6 space-y-5">
          {/* 标题 */}
          <div>
            <label className="text-sm font-medium mb-1.5 block">
              问题标题 <span className="text-destructive">*</span>
            </label>
            <Input
              placeholder="用一句话描述你的问题..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
            />
          </div>

          {/* 内容 */}
          <div>
            <label className="text-sm font-medium mb-1.5 block">
              问题详情 <span className="text-destructive">*</span>
            </label>
            <Textarea
              placeholder="详细描述你的情境、困惑、已尝试的方法..."
              rows={6}
              value={content}
              onChange={(e) => setContent(e.target.value)}
            />
          </div>

          {/* 模式 */}
          <div>
            <label className="text-sm font-medium mb-1.5 block">
              回答模式 <span className="text-destructive">*</span>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <ModeCard
                active={mode === "ZHIHU"}
                onClick={() => setMode("ZHIHU")}
                emoji="📝"
                label="知乎模式"
                desc="一问多答，每位专家给完整回答"
              />
              <ModeCard
                active={mode === "CHAT"}
                onClick={() => setMode("CHAT")}
                emoji="💬"
                label="聊天模式"
                desc="多轮对话，可以追问"
              />
            </div>
          </div>

          {/* 板块 */}
          <div>
            <label className="text-sm font-medium mb-1.5 block">板块</label>
            <div className="flex gap-2 flex-wrap">
              {boards.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    setBoardSlug(b.slug);
                    setAddingBoard(false);
                  }}
                  className={cn(
                    "px-3 py-1.5 rounded-full text-sm border transition",
                    boardSlug === b.slug && !addingBoard
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background hover:border-primary/50"
                  )}
                >
                  {b.icon} {b.name}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setAddingBoard(true);
                  setBoardSlug("");
                }}
                className={cn(
                  "px-3 py-1.5 rounded-full text-sm border border-dashed transition",
                  addingBoard
                    ? "bg-primary/10 border-primary text-primary"
                    : "text-muted-foreground hover:border-primary/50"
                )}
              >
                <Plus className="h-3.5 w-3.5 inline mr-1" />
                新建板块
              </button>
            </div>
            {addingBoard && (
              <Input
                className="mt-2"
                placeholder="输入新板块名..."
                value={newBoardName}
                onChange={(e) => setNewBoardName(e.target.value)}
                maxLength={30}
              />
            )}
          </div>

          {/* 标签 */}
          <div>
            <label className="text-sm font-medium mb-1.5 block">
              标签{" "}
              <span className="text-xs text-muted-foreground">
                （最多 6 个，回车添加）
              </span>
            </label>
            <div className="flex gap-2 flex-wrap items-center">
              {tags.map((t) => (
                <Badge key={t} variant="secondary" className="gap-1">
                  #{t}
                  <button
                    type="button"
                    onClick={() => removeTag(t)}
                    className="hover:text-destructive"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))}
              {tags.length < 6 && (
                <Input
                  className="h-8 flex-1 min-w-[150px] text-sm"
                  placeholder="+ 添加标签"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") {
                      e.preventDefault();
                      addTag();
                    }
                  }}
                  onBlur={addTag}
                />
              )}
            </div>
          </div>

          {/* 邀请专家 */}
          <div>
            <label className="text-sm font-medium mb-1.5 block">
              邀请专家（最多 5 位）
            </label>
            {selectedExperts.length > 0 && (
              <div className="flex gap-2 flex-wrap mb-2">
                {selectedExperts.map((e) => (
                  <Badge key={e.id} variant="secondary" className="gap-1 py-1">
                    <span className="text-base">{e.avatar}</span>
                    {e.name}
                    <button
                      type="button"
                      onClick={() => toggleExpert(e.id)}
                      className="hover:text-destructive ml-1"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowExpertPicker((v) => !v)}
            >
              <Users className="h-4 w-4" />
              {showExpertPicker ? "收起" : "挑选专家"}
            </Button>
            {showExpertPicker && (
              <Card className="mt-2">
                <CardContent className="p-3">
                  <Input
                    className="mb-3"
                    placeholder="搜索专家..."
                    value={expertSearch}
                    onChange={(e) => setExpertSearch(e.target.value)}
                  />
                  <div className="max-h-64 overflow-y-auto grid grid-cols-2 gap-2 scrollbar-thin">
                    {filteredExperts.map((e) => {
                      const picked = selectedExpertIds.includes(e.id);
                      return (
                        <button
                          key={e.id}
                          type="button"
                          onClick={() => toggleExpert(e.id)}
                          className={cn(
                            "flex items-center gap-2 p-2 rounded-lg border transition text-left",
                            picked
                              ? "bg-primary/10 border-primary"
                              : "border-input hover:border-primary/50"
                          )}
                        >
                          <span className="text-2xl">{e.avatar || "🧑"}</span>
                          <div className="flex-1 min-w-0">
                            <div className="font-medium text-sm line-clamp-1">
                              {e.name}
                            </div>
                            <div className="text-[10px] text-muted-foreground line-clamp-1">
                              {e.category.icon} {e.category.name}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>

          {/* 提交 */}
          <div className="flex gap-2 pt-2">
            <Button
              variant="gradient"
              size="lg"
              className="flex-1"
              onClick={submit}
              disabled={
                submitting ||
                !title.trim() ||
                !content.trim() ||
                (addingBoard && !newBoardName.trim())
              }
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> 发布中...
                </>
              ) : (
                <>发布问题</>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function ModeCard({
  active,
  onClick,
  emoji,
  label,
  desc,
}: {
  active: boolean;
  onClick: () => void;
  emoji: string;
  label: string;
  desc: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "p-3 rounded-lg border text-left transition",
        active
          ? "bg-primary/5 border-primary ring-2 ring-primary/30"
          : "bg-background hover:border-primary/50"
      )}
    >
      <div className="flex items-center gap-2 mb-1">
        <span className="text-xl">{emoji}</span>
        <span className="font-semibold text-sm">{label}</span>
      </div>
      <div className="text-xs text-muted-foreground">{desc}</div>
    </button>
  );
}

export default function NewQuestionPage() {
  return (
    <Suspense fallback={<div className="container py-6">加载中...</div>}>
      <NewQuestionInner />
    </Suspense>
  );
}
