"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Markdown } from "@/components/ui/markdown";
import { Input } from "@/components/ui/input";
import {
  ArrowLeft,
  Loader2,
  Send,
  Sparkles,
  Users,
  Plus,
  X,
} from "lucide-react";
import { cn, formatRelativeTime } from "@/lib/utils";

type Expert = {
  id: string;
  slug: string;
  name: string;
  avatar?: string | null;
  tagline?: string | null;
  category: { name: string; icon?: string | null };
};

type Invitation = {
  id: string;
  status: string;
  expert: Expert & { skillContent?: string };
};

type Answer = {
  id: string;
  content: string;
  createdAt: string;
  likeCount: number;
  expert: Expert;
};

type Question = {
  id: string;
  title: string;
  content: string;
  mode: "ZHIHU" | "CHAT";
  createdAt: string;
  viewCount: number;
  answerCount: number;
  board: { name: string; icon?: string | null } | null;
  tags: Array<{ tag: { name: string } }>;
  invitations: Invitation[];
  answers: Answer[];
};

export default function QuestionPage() {
  const params = useParams<{ id: string }>();
  const [q, setQ] = useState<Question | null>(null);
  const [loading, setLoading] = useState(true);
  const [streamingByExpert, setStreamingByExpert] = useState<
    Record<string, string>
  >({});
  const [loadingExpert, setLoadingExpert] = useState<string | null>(null);

  // 邀请更多
  const [showPicker, setShowPicker] = useState(false);
  const [allExperts, setAllExperts] = useState<Expert[]>([]);
  const [expertSearch, setExpertSearch] = useState("");

  const loadQuestion = useCallback(async () => {
    const res = await fetch(`/api/questions/${params.id}`);
    const d = await res.json();
    setQ(d.question);
    setLoading(false);
  }, [params.id]);

  useEffect(() => {
    loadQuestion();
  }, [loadQuestion]);

  useEffect(() => {
    if (showPicker && allExperts.length === 0) {
      fetch("/api/experts?limit=100")
        .then((r) => r.json())
        .then((d) => setAllExperts(d.experts || []));
    }
  }, [showPicker, allExperts.length]);

  // 触发专家回答
  const askExpert = async (expert: Expert) => {
    if (!q || loadingExpert) return;
    setLoadingExpert(expert.id);
    setStreamingByExpert((prev) => ({ ...prev, [expert.id]: "" }));
    try {
      const res = await fetch("/api/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId: q.id, expertId: expert.id }),
      });
      if (!res.body) throw new Error("no stream");
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buffer = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += dec.decode(value, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop() || "";
        for (const part of parts) {
          const lines = part.split("\n");
          const ev = lines.find((l) => l.startsWith("event:"))?.slice(6).trim();
          const data = lines.find((l) => l.startsWith("data:"))?.slice(5).trim();
          if (!ev || !data) continue;
          try {
            const j = JSON.parse(data);
            if (ev === "token") {
              setStreamingByExpert((prev) => ({
                ...prev,
                [expert.id]: (prev[expert.id] || "") + j.text,
              }));
            } else if (ev === "complete") {
              await loadQuestion();
              setStreamingByExpert((prev) => {
                const n = { ...prev };
                delete n[expert.id];
                return n;
              });
            } else if (ev === "error") {
              alert("回答失败: " + j.message);
            }
          } catch {}
        }
      }
    } catch (e) {
      alert("回答失败");
    } finally {
      setLoadingExpert(null);
    }
  };

  const invitedExpertIds = q ? q.invitations.map((i) => i.expert.id) : [];
  const inviteMore = async (expertId: string) => {
    await fetch("/api/invitations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionId: q!.id, expertIds: [expertId] }),
    });
    await loadQuestion();
  };

  if (loading) {
    return (
      <div className="container py-12 text-center">
        <Loader2 className="h-6 w-6 animate-spin mx-auto text-primary" />
      </div>
    );
  }
  if (!q) {
    return <div className="container py-12 text-center">问题不存在</div>;
  }

  return (
    <div className="container py-6 max-w-4xl">
      <Link
        href="/plaza"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary mb-4"
      >
        <ArrowLeft className="h-4 w-4" /> 返回广场
      </Link>

      {/* 问题 */}
      <Card>
        <CardContent className="p-5 md:p-6">
          <div className="flex items-start gap-2 mb-2 flex-wrap">
            {q.board && (
              <Badge variant="ghost">
                {q.board.icon} {q.board.name}
              </Badge>
            )}
            <Badge
              variant={q.mode === "CHAT" ? "default" : "secondary"}
              className="text-xs"
            >
              {q.mode === "CHAT" ? "💬 聊天模式" : "📝 知乎模式"}
            </Badge>
            <span className="text-xs text-muted-foreground ml-auto">
              {formatRelativeTime(q.createdAt)} · 浏览 {q.viewCount}
            </span>
          </div>
          <h1 className="text-xl md:text-2xl font-bold leading-tight mb-3">
            {q.title}
          </h1>
          <div className="text-sm md:text-[15px] leading-7 text-muted-foreground whitespace-pre-wrap">
            {q.content}
          </div>
          {q.tags.length > 0 && (
            <div className="flex gap-1 flex-wrap mt-3">
              {q.tags.map((t, i) => (
                <Badge key={i} variant="outline" className="text-[10px]">
                  #{t.tag.name}
                </Badge>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 已邀请专家 */}
      <section className="mt-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" />
            受邀专家 ({q.invitations.length})
          </h2>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowPicker((v) => !v)}
          >
            <Plus className="h-3.5 w-3.5" />
            邀请更多
          </Button>
        </div>
        {q.invitations.length === 0 ? (
          <div className="text-sm text-muted-foreground text-center py-6 border border-dashed rounded-lg">
            还没有邀请专家，点击上面"邀请更多"开始
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
            {q.invitations.map((inv) => (
              <ExpertChip
                key={inv.id}
                expert={inv.expert}
                status={inv.status}
              />
            ))}
          </div>
        )}

        {showPicker && (
          <Card className="mt-3">
            <CardContent className="p-3">
              <Input
                placeholder="搜索专家..."
                className="mb-3"
                value={expertSearch}
                onChange={(e) => setExpertSearch(e.target.value)}
              />
              <div className="max-h-64 overflow-y-auto grid grid-cols-2 md:grid-cols-3 gap-2 scrollbar-thin">
                {allExperts
                  .filter(
                    (e) =>
                      !invitedExpertIds.includes(e.id) &&
                      (!expertSearch ||
                        e.name.includes(expertSearch) ||
                        e.category.name.includes(expertSearch))
                  )
                  .map((e) => (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => inviteMore(e.id)}
                      className="flex items-center gap-2 p-2 rounded-lg border text-left hover:border-primary/50"
                    >
                      <span className="text-2xl">{e.avatar || "🧑"}</span>
                      <div className="flex-1 min-w-0">
                        <div className="font-medium text-sm line-clamp-1">
                          {e.name}
                        </div>
                        <div className="text-[10px] text-muted-foreground line-clamp-1">
                          {e.category.name}
                        </div>
                      </div>
                    </button>
                  ))}
              </div>
            </CardContent>
          </Card>
        )}
      </section>

      {/* 主体：知乎模式 vs 聊天模式 */}
      {q.mode === "ZHIHU" ? (
        <ZhihuView
          question={q}
          loadingExpert={loadingExpert}
          streamingByExpert={streamingByExpert}
          onAsk={askExpert}
        />
      ) : (
        <ChatView question={q} />
      )}
    </div>
  );
}

// ==================== 知乎模式 ====================

function ZhihuView({
  question,
  loadingExpert,
  streamingByExpert,
  onAsk,
}: {
  question: Question;
  loadingExpert: string | null;
  streamingByExpert: Record<string, string>;
  onAsk: (expert: Expert) => void;
}) {
  const answeredExpertIds = new Set(
    question.answers.map((a) => a.expert.id)
  );
  return (
    <section className="mt-6 space-y-4">
      {/* 待回答 */}
      {question.invitations
        .filter((inv) => !answeredExpertIds.has(inv.expert.id))
        .map((inv) => (
          <Card key={inv.id} className="border-dashed">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="text-3xl">{inv.expert.avatar || "🧑"}</div>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold">{inv.expert.name}</div>
                  <div className="text-xs text-muted-foreground line-clamp-1">
                    {inv.expert.tagline || inv.expert.category.name}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="gradient"
                  onClick={() => onAsk(inv.expert)}
                  disabled={!!loadingExpert}
                >
                  {loadingExpert === inv.expert.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  {loadingExpert === inv.expert.id ? "回答中..." : "请 TA 回答"}
                </Button>
              </div>
              {streamingByExpert[inv.expert.id] && (
                <div className="mt-3 border-t pt-3">
                  <Markdown content={streamingByExpert[inv.expert.id] + " ▊"} />
                </div>
              )}
            </CardContent>
          </Card>
        ))}

      {/* 已回答 */}
      {question.answers.map((a) => (
        <Card key={a.id}>
          <CardContent className="p-5">
            <div className="flex items-center gap-3 mb-3 pb-3 border-b">
              <div className="text-3xl">{a.expert.avatar || "🧑"}</div>
              <div className="flex-1">
                <Link
                  href={`/experts/${a.expert.slug}`}
                  className="font-semibold hover:text-primary"
                >
                  {a.expert.name}
                </Link>
                <div className="text-xs text-muted-foreground">
                  {formatRelativeTime(a.createdAt)}
                </div>
              </div>
            </div>
            <Markdown content={a.content} />
          </CardContent>
        </Card>
      ))}

      {question.invitations.length === 0 && (
        <div className="text-center py-10 border border-dashed rounded-xl text-sm text-muted-foreground">
          还没有邀请任何专家，邀请后即可让他们回答
        </div>
      )}
    </section>
  );
}

// ==================== 聊天模式 = 群聊模式 ====================

type GroupMsg = {
  id: string;
  role: "user" | "assistant";
  expertId?: string;
  expertName?: string;
  expertAvatar?: string | null;
  content: string;
};

function ChatView({ question }: { question: Question }) {
  const [messages, setMessages] = useState<GroupMsg[]>([]);
  const [sessionId, setSessionId] = useState<string | undefined>();
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [currentSpeaker, setCurrentSpeaker] = useState<{
    expertId: string;
    name: string;
    avatar?: string | null;
    buf: string;
    position: number;
    total: number;
  } | null>(null);
  // 历史加载状态: null=尚未加载, true=有历史, false=无历史
  const [historyLoaded, setHistoryLoaded] = useState<boolean | null>(null);
  const sentInitialRef = useRef(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  // 有序专家列表（按邀请顺序）
  const roster = question.invitations.map((inv) => inv.expert);
  const expertIds = roster.map((e) => e.id);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, currentSpeaker]);

  // 进页面先读已有群聊历史（避免刷新重跑烧 API）
  useEffect(() => {
    let aborted = false;
    (async () => {
      try {
        const res = await fetch(`/api/questions/${question.id}/chat`);
        const d = await res.json();
        if (aborted) return;
        if (d.sessionId && Array.isArray(d.messages) && d.messages.length > 0) {
          setSessionId(d.sessionId);
          setMessages(
            d.messages.map((m: any) => ({
              id: m.id,
              role: (m.role as string).toLowerCase() as "user" | "assistant",
              content: m.content,
              expertId: m.expertId ?? undefined,
              expertName: m.expertName ?? undefined,
              expertAvatar: m.expertAvatar ?? undefined,
            }))
          );
          setHistoryLoaded(true);
        } else {
          setHistoryLoaded(false);
        }
      } catch (e) {
        console.error("load chat history failed", e);
        if (!aborted) setHistoryLoaded(false);
      }
    })();
    return () => {
      aborted = true;
    };
  }, [question.id]);

  // 首次自动触发群聊：仅当
  //   1) 历史已加载完（historyLoaded !== null）
  //   2) 没有历史（historyLoaded === false）
  //   3) 有邀请专家
  //   4) 还没自动发起过（ref 守卫，StrictMode 也只进一次）
  useEffect(() => {
    if (historyLoaded !== false) return;
    if (roster.length === 0) return;
    if (sentInitialRef.current) return;
    sentInitialRef.current = true;
    const firstText = `${question.title}\n\n${question.content}`;
    sendMessage(firstText, /* skipOptimisticUser */ false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historyLoaded, roster.length]);

  const sendMessage = async (
    text: string,
    skipOptimisticUser = false
  ) => {
    if (streaming) return;
    const content = text.trim();
    if (!content) return;

    // 乐观把 user 消息加到本地列表
    if (!skipOptimisticUser) {
      setMessages((prev) => [
        ...prev,
        {
          id: `local-${Date.now()}`,
          role: "user",
          content,
        },
      ]);
    }
    setStreaming(true);

    try {
      const res = await fetch("/api/group-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionId: question.id,
          sessionId,
          userMessage: content,
          expertIds,
        }),
      });
      if (!res.body) throw new Error("no stream");
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const parts = buf.split("\n\n");
        buf = parts.pop() || "";
        for (const part of parts) {
          const lines = part.split("\n");
          const ev = lines
            .find((l) => l.startsWith("event:"))
            ?.slice(6)
            .trim();
          const data = lines
            .find((l) => l.startsWith("data:"))
            ?.slice(5)
            .trim();
          if (!ev || !data) continue;
          try {
            const j = JSON.parse(data);
            if (ev === "session") {
              setSessionId(j.sessionId);
            } else if (ev === "turn") {
              setCurrentSpeaker({
                expertId: j.expertId,
                name: j.expertName,
                avatar: j.expertAvatar,
                buf: "",
                position: j.position,
                total: j.total,
              });
            } else if (ev === "token") {
              setCurrentSpeaker((prev) =>
                prev && prev.expertId === j.expertId
                  ? { ...prev, buf: prev.buf + j.text }
                  : prev
              );
            } else if (ev === "turn-done") {
              setMessages((prev) => [
                ...prev,
                {
                  id: `m-${Date.now()}-${Math.random()}`,
                  role: "assistant",
                  expertId: j.expertId,
                  expertName: roster.find((e) => e.id === j.expertId)?.name,
                  expertAvatar: roster.find((e) => e.id === j.expertId)
                    ?.avatar,
                  content: j.fullText,
                },
              ]);
              setCurrentSpeaker(null);
            } else if (ev === "error") {
              alert("群聊出错: " + j.message);
            }
          } catch {}
        }
      }
    } catch (e) {
      console.error(e);
      alert("群聊出错");
    } finally {
      setStreaming(false);
      setCurrentSpeaker(null);
    }
  };

  if (roster.length === 0) {
    return (
      <div className="mt-6 text-center py-10 border border-dashed rounded-xl text-sm text-muted-foreground">
        聊天模式需要先邀请专家
      </div>
    );
  }

  return (
    <section className="mt-6 border rounded-xl overflow-hidden bg-card">
      {/* 群聊头：在场成员 */}
      <div className="flex items-center gap-2 p-3 border-b bg-muted/30 overflow-x-auto no-scrollbar">
        <span className="text-xs text-muted-foreground flex-shrink-0">
          🗣 群聊中
        </span>
        {roster.map((e, i) => (
          <div
            key={e.id}
            className="flex items-center gap-1 px-2 py-1 rounded-full bg-background border text-xs whitespace-nowrap"
            title={`第 ${i + 1} 位发言`}
          >
            <span className="text-base">{e.avatar || "🧑"}</span>
            <span className="font-medium">{e.name}</span>
            <span className="text-muted-foreground text-[10px]">
              #{i + 1}
            </span>
          </div>
        ))}
      </div>

      {/* 消息流 */}
      <div className="p-4 h-[60vh] md:h-[65vh] overflow-y-auto scrollbar-thin bg-muted/20">
        {historyLoaded === null && (
          <div className="text-center text-xs text-muted-foreground py-4 flex items-center justify-center gap-2">
            <Loader2 className="h-3 w-3 animate-spin" />
            加载聊天记录...
          </div>
        )}
        {messages.map((m) => (
          <GroupBubble key={m.id} msg={m} />
        ))}
        {currentSpeaker && (
          <GroupBubble
            msg={{
              id: "streaming",
              role: "assistant",
              expertId: currentSpeaker.expertId,
              expertName: currentSpeaker.name,
              expertAvatar: currentSpeaker.avatar,
              content:
                currentSpeaker.buf.length > 0
                  ? currentSpeaker.buf + " ▊"
                  : `（${currentSpeaker.name} 正在输入...）`,
            }}
            isStreaming
            progress={`${currentSpeaker.position}/${currentSpeaker.total}`}
          />
        )}
        {streaming && !currentSpeaker && (
          <div className="text-sm text-muted-foreground animate-pulse-soft text-center py-2">
            群聊开始...
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* 输入 */}
      <div className="border-t p-3 bg-background">
        <div className="flex gap-2">
          <Input
            placeholder={
              streaming
                ? "专家们正在依次发言..."
                : `向 ${roster.length} 位专家一起发言...`
            }
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                const t = input.trim();
                if (t) {
                  setInput("");
                  sendMessage(t);
                }
              }
            }}
            disabled={streaming}
          />
          <Button
            onClick={() => {
              const t = input.trim();
              if (t) {
                setInput("");
                sendMessage(t);
              }
            }}
            disabled={streaming || !input.trim()}
            variant="gradient"
          >
            {streaming ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </Button>
        </div>
        <p className="text-[11px] text-muted-foreground mt-1.5">
          💡 群聊模式：一条消息发出后，{roster.length} 位专家会按顺序依次发言，后面的专家能看到前面人说了什么
        </p>
      </div>
    </section>
  );
}

function GroupBubble({
  msg,
  isStreaming,
  progress,
}: {
  msg: GroupMsg;
  isStreaming?: boolean;
  progress?: string;
}) {
  if (msg.role === "user") {
    return (
      <div className="flex justify-end mb-3">
        <div className="max-w-[85%] bg-primary text-primary-foreground rounded-2xl rounded-tr-sm px-4 py-2.5 shadow-sm">
          <div className="whitespace-pre-wrap text-sm leading-6">
            {msg.content}
          </div>
        </div>
      </div>
    );
  }
  // 清洗 AI 偶尔自加的 "[乔布斯]：" 这种前缀（因历史消息格式被模型模仿）
  const cleanContent = msg.content
    .replace(/^\s*\[[^\]]{1,20}\]\s*[:：]\s*/, "")
    .replace(/^\s*（[^）]{1,20}）\s*[:：]?\s*/, "");

  // 按 \n\n 拆成多个小气泡（模拟微信连发）
  const parts = cleanContent.split(/\n\n+/).filter((p) => p.trim());
  return (
    <div className="flex gap-2 mb-4">
      <div className="text-2xl flex-shrink-0 mt-0.5">
        {msg.expertAvatar || "🧑"}
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-xs text-muted-foreground mb-1 flex items-center gap-2">
          <span className="font-medium">{msg.expertName}</span>
          {isStreaming && progress && (
            <span className="px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[10px]">
              第 {progress} 位发言中
            </span>
          )}
        </div>
        <div className="space-y-1.5">
          {parts.length > 0 ? (
            parts.map((p, i) => (
              <div key={i} className="flex">
                <div
                  className={cn(
                    "max-w-[90%] bg-background border rounded-2xl rounded-tl-sm px-3.5 py-2 shadow-sm text-sm leading-6 whitespace-pre-wrap break-words",
                    isStreaming && i === parts.length - 1 && "animate-fade-in"
                  )}
                >
                  {p}
                </div>
              </div>
            ))
          ) : (
            <div className="flex">
              <div className="max-w-[90%] bg-background border rounded-2xl rounded-tl-sm px-3.5 py-2 shadow-sm text-sm text-muted-foreground italic">
                {msg.content}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ExpertChip({
  expert,
  status,
}: {
  expert: Expert;
  status: string;
}) {
  return (
    <Link href={`/experts/${expert.slug}`}>
      <div className="flex items-center gap-2 p-2 rounded-lg border hover:border-primary/50 transition">
        <span className="text-2xl">{expert.avatar || "🧑"}</span>
        <div className="flex-1 min-w-0">
          <div className="font-medium text-sm line-clamp-1">{expert.name}</div>
          <div className="text-[10px] text-muted-foreground">
            {status === "ANSWERED" ? "✅ 已回答" : "⏳ 待回答"}
          </div>
        </div>
      </div>
    </Link>
  );
}
