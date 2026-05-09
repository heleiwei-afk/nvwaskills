"use client";

import { useEffect, useState, Suspense, useRef, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Markdown } from "@/components/ui/markdown";
import { Badge } from "@/components/ui/badge";
import {
  ArrowLeft,
  Loader2,
  Send,
  RotateCcw,
} from "lucide-react";

/**
 * 快捷聊天：直接跟某个专家聊，不创建问题
 * /chat?expertId=xxx
 */
function ChatPageInner() {
  const sp = useSearchParams();
  const expertId = sp.get("expertId");
  const [expert, setExpert] = useState<any>(null);
  const [messages, setMessages] = useState<
    Array<{ role: "user" | "assistant"; content: string }>
  >([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [streamBuf, setStreamBuf] = useState("");
  const [sessionId, setSessionId] = useState<string | undefined>();
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!expertId) return;
    fetch(`/api/experts`)
      .then((r) => r.json())
      .then((d) => {
        const e = (d.experts || []).find((x: any) => x.id === expertId);
        setExpert(e);
      });
  }, [expertId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamBuf]);

  const send = useCallback(async () => {
    if (streaming || !expertId || !input.trim()) return;
    const text = input.trim();
    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: text }]);
    setStreaming(true);
    setStreamBuf("");
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expertId,
          sessionId,
          userMessage: text,
          history: messages,
        }),
      });
      if (!res.body) throw new Error("no stream");
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let full = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const parts = buf.split("\n\n");
        buf = parts.pop() || "";
        for (const part of parts) {
          const lines = part.split("\n");
          const ev = lines.find((l) => l.startsWith("event:"))?.slice(6).trim();
          const dLine = lines.find((l) => l.startsWith("data:"))?.slice(5).trim();
          if (!ev || !dLine) continue;
          try {
            const j = JSON.parse(dLine);
            if (ev === "session") setSessionId(j.sessionId);
            else if (ev === "token") {
              full += j.text;
              setStreamBuf(full);
            } else if (ev === "complete") {
              setMessages((prev) => [
                ...prev,
                { role: "assistant", content: full },
              ]);
              setStreamBuf("");
            } else if (ev === "error") {
              alert(j.message);
            }
          } catch {}
        }
      }
    } finally {
      setStreaming(false);
    }
  }, [streaming, expertId, input, messages, sessionId]);

  if (!expertId) {
    return (
      <div className="container py-12 text-center text-sm text-muted-foreground">
        请通过专家详情页进入聊天
      </div>
    );
  }
  if (!expert) {
    return (
      <div className="container py-12 text-center">
        <Loader2 className="h-6 w-6 animate-spin mx-auto text-primary" />
      </div>
    );
  }

  return (
    <div className="container py-6 max-w-3xl">
      <Link
        href={`/experts/${expert.slug}`}
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary mb-4"
      >
        <ArrowLeft className="h-4 w-4" /> 返回专家详情
      </Link>

      <Card>
        <CardContent className="p-4 flex items-center gap-3 border-b">
          <span className="text-4xl">{expert.avatar || "🧑"}</span>
          <div className="flex-1 min-w-0">
            <div className="font-bold">{expert.name}</div>
            <div className="text-xs text-muted-foreground line-clamp-1">
              {expert.tagline || expert.domain}
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              setMessages([]);
              setSessionId(undefined);
            }}
            title="清空对话"
          >
            <RotateCcw className="h-4 w-4" />
          </Button>
        </CardContent>

        <div className="h-[65vh] overflow-y-auto scrollbar-thin p-4 bg-muted/20">
          {messages.length === 0 && !streaming && (
            <div className="text-center text-sm text-muted-foreground py-10">
              <span className="text-4xl block mb-2">{expert.avatar}</span>
              <p>你好，我是 {expert.name}。</p>
              {expert.tagline && (
                <p className="mt-1 italic">"{expert.tagline}"</p>
              )}
              <p className="mt-2 text-xs">开始聊点什么吧</p>
            </div>
          )}
          {messages.map((m, i) => (
            <div
              key={i}
              className={`mb-3 flex ${m.role === "user" ? "justify-end" : ""}`}
            >
              {m.role === "assistant" && (
                <div className="text-2xl mr-2 flex-shrink-0">
                  {expert.avatar}
                </div>
              )}
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-2.5 ${
                  m.role === "user"
                    ? "bg-primary text-primary-foreground rounded-tr-sm"
                    : "bg-background border rounded-tl-sm"
                }`}
              >
                {m.role === "user" ? (
                  <div className="text-sm whitespace-pre-wrap leading-6">
                    {m.content}
                  </div>
                ) : (
                  <Markdown content={m.content} />
                )}
              </div>
            </div>
          ))}
          {streamBuf && (
            <div className="mb-3 flex">
              <div className="text-2xl mr-2 flex-shrink-0">
                {expert.avatar}
              </div>
              <div className="max-w-[85%] rounded-2xl rounded-tl-sm px-4 py-2.5 bg-background border">
                <Markdown content={streamBuf + " ▊"} />
              </div>
            </div>
          )}
          {streaming && !streamBuf && (
            <div className="text-sm text-muted-foreground animate-pulse-soft ml-10">
              {expert.name} 思考中...
            </div>
          )}
          <div ref={endRef} />
        </div>

        <div className="border-t p-3 flex gap-2">
          <Input
            placeholder={`跟 ${expert.name} 聊聊...`}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            disabled={streaming}
          />
          <Button
            variant="gradient"
            onClick={send}
            disabled={streaming || !input.trim()}
          >
            {streaming ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </Button>
        </div>
      </Card>
    </div>
  );
}

export default function ChatPage() {
  return (
    <Suspense fallback={<div className="container py-6">加载中...</div>}>
      <ChatPageInner />
    </Suspense>
  );
}
