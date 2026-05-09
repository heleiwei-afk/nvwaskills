"use client";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Wand2,
  Loader2,
  CheckCircle2,
  XCircle,
  ArrowRight,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";

type Category = { id: string; slug: string; name: string; icon?: string | null };

type StageState = {
  key: string;
  label: string;
  emoji: string;
  description: string;
  status: "pending" | "running" | "done" | "error";
  output: string;
};

const INITIAL_STAGES: StageState[] = [
  {
    key: "meta",
    label: "识别人物",
    emoji: "🎯",
    description: "识别基础信息",
    status: "pending",
    output: "",
  },
  {
    key: "research",
    label: "调研人物",
    emoji: "🔍",
    description: "收集著作、访谈、观点",
    status: "pending",
    output: "",
  },
  {
    key: "models",
    label: "提炼心智模型",
    emoji: "🧠",
    description: "抽取认知框架",
    status: "pending",
    output: "",
  },
  {
    key: "dna",
    label: "表达DNA",
    emoji: "🎙️",
    description: "分析语气用词",
    status: "pending",
    output: "",
  },
  {
    key: "compile",
    label: "合成SKILL",
    emoji: "✨",
    description: "入库可用",
    status: "pending",
    output: "",
  },
];

export default function CreateExpertPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [hint, setHint] = useState("");
  const [categorySlug, setCategorySlug] = useState("");
  const [categories, setCategories] = useState<Category[]>([]);
  const [stages, setStages] = useState<StageState[]>(INITIAL_STAGES);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState<null | { expert: any }>(null);
  const [error, setError] = useState<string | null>(null);
  const outputRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/taxonomy")
      .then((r) => r.json())
      .then((d) => setCategories(d.categories || []));
  }, []);

  // 自动滚动
  useEffect(() => {
    if (outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [stages]);

  const start = async () => {
    if (!name.trim()) return;
    setRunning(true);
    setDone(null);
    setError(null);
    setStages(INITIAL_STAGES.map((s) => ({ ...s, status: "pending", output: "" })));

    try {
      const res = await fetch("/api/clone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          hint: hint.trim(),
          categorySlug,
        }),
      });
      if (!res.ok || !res.body) {
        const t = await res.text();
        throw new Error(t || "请求失败");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done: streamDone } = await reader.read();
        if (streamDone) break;
        buffer += decoder.decode(value, { stream: true });

        // 解析 SSE
        const parts = buffer.split("\n\n");
        buffer = parts.pop() || "";
        for (const part of parts) {
          const lines = part.split("\n");
          const evtLine = lines.find((l) => l.startsWith("event:"));
          const dataLine = lines.find((l) => l.startsWith("data:"));
          if (!evtLine || !dataLine) continue;
          const evt = evtLine.slice(6).trim();
          let data: any = null;
          try {
            data = JSON.parse(dataLine.slice(5).trim());
          } catch {
            continue;
          }

          if (evt === "stage") {
            setStages((prev) =>
              prev.map((s) =>
                s.key === data.stage
                  ? { ...s, status: "running", output: "" }
                  : s
              )
            );
          } else if (evt === "token") {
            setStages((prev) =>
              prev.map((s) =>
                s.key === data.stage
                  ? { ...s, output: s.output + data.text }
                  : s
              )
            );
          } else if (evt === "stage-done") {
            setStages((prev) =>
              prev.map((s) =>
                s.key === data.stage ? { ...s, status: "done" } : s
              )
            );
          } else if (evt === "complete") {
            setDone({ expert: data.expert });
          } else if (evt === "error") {
            setError(data.message || "克隆失败");
            setStages((prev) =>
              prev.map((s) =>
                s.status === "running" ? { ...s, status: "error" } : s
              )
            );
          }
        }
      }
    } catch (e: any) {
      setError(e?.message ?? "克隆失败");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="container py-6 max-w-3xl">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-2">
          <Wand2 className="h-7 w-7 text-primary" />
          克隆一个虚拟专家
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          输入人物名字，女娲自动完成 4 步调研-提炼-DNA-合成，生成可调用的专家 skill
        </p>
      </div>

      {!done && (
        <Card>
          <CardContent className="p-5 md:p-6 space-y-4">
            <div>
              <label className="text-sm font-medium mb-1.5 block">
                人物名字 <span className="text-destructive">*</span>
              </label>
              <Input
                placeholder="例：雷军、张小龙、彼得·蒂尔、稻盛和夫..."
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={running}
              />
            </div>

            <div>
              <label className="text-sm font-medium mb-1.5 block">
                选择分类 <span className="text-destructive">*</span>
              </label>
              <div className="flex flex-wrap gap-2">
                {categories.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    disabled={running}
                    onClick={() => setCategorySlug(c.slug)}
                    className={cn(
                      "px-3 py-1.5 rounded-full text-sm border transition-all",
                      categorySlug === c.slug
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background hover:border-primary/50"
                    )}
                  >
                    {c.icon} {c.name}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-sm font-medium mb-1.5 block">
                补充信息（可选）
              </label>
              <Textarea
                placeholder="如果 AI 不一定认识，可以在这里补充：身份、知名作品、主要观点..."
                rows={3}
                value={hint}
                onChange={(e) => setHint(e.target.value)}
                disabled={running}
              />
            </div>

            <Button
              variant="gradient"
              size="lg"
              className="w-full"
              onClick={start}
              disabled={running || !name.trim() || !categorySlug}
            >
              {running ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" /> 克隆中...
                </>
              ) : (
                <>
                  <Sparkles className="h-5 w-5" /> 开始克隆
                </>
              )}
            </Button>

            {error && (
              <div className="text-sm text-destructive border border-destructive/30 bg-destructive/5 rounded-lg p-3">
                ⚠️ {error}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* 阶段展示 */}
      {(running || done || stages.some((s) => s.status !== "pending")) && (
        <div className="mt-6 space-y-3">
          {stages.map((s, i) => (
            <StageCard key={s.key} stage={s} index={i} />
          ))}
        </div>
      )}

      {/* 完成 */}
      {done && (
        <Card className="mt-6 border-emerald-300 bg-emerald-50/50 dark:bg-emerald-500/5 dark:border-emerald-500/30">
          <CardContent className="p-6 text-center space-y-4">
            <div className="text-6xl">{done.expert.avatar || "🎉"}</div>
            <div>
              <div className="text-xl font-bold">{done.expert.name}</div>
              {done.expert.tagline && (
                <div className="text-sm text-muted-foreground mt-1 italic">
                  "{done.expert.tagline}"
                </div>
              )}
            </div>
            <Badge variant="success" className="inline-flex">
              <CheckCircle2 className="h-3 w-3 mr-1" /> 克隆成功
            </Badge>
            <div className="flex gap-2 justify-center flex-wrap">
              <Link href={`/experts/${done.expert.slug}`}>
                <Button variant="gradient">
                  查看专家详情 <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href={`/plaza/new?expertId=${done.expert.id}`}>
                <Button variant="outline">立即邀请 TA 答题</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function StageCard({ stage, index }: { stage: StageState; index: number }) {
  const Icon =
    stage.status === "running"
      ? Loader2
      : stage.status === "done"
        ? CheckCircle2
        : stage.status === "error"
          ? XCircle
          : null;

  return (
    <Card
      className={cn(
        "transition-all",
        stage.status === "running" && "border-primary ring-2 ring-primary/20",
        stage.status === "done" && "border-emerald-300 dark:border-emerald-500/30",
        stage.status === "error" && "border-destructive"
      )}
    >
      <CardContent className="p-4">
        <div className="flex items-center gap-3 mb-2">
          <div className="text-2xl">{stage.emoji}</div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">
                步骤 {index + 1}
              </span>
              <span className="font-semibold">{stage.label}</span>
              {Icon && (
                <Icon
                  className={cn(
                    "h-4 w-4",
                    stage.status === "running" && "animate-spin text-primary",
                    stage.status === "done" && "text-emerald-500",
                    stage.status === "error" && "text-destructive"
                  )}
                />
              )}
            </div>
            <div className="text-xs text-muted-foreground">
              {stage.description}
            </div>
          </div>
        </div>
        {stage.output && (
          <div className="mt-2 text-xs text-muted-foreground bg-muted/50 rounded-md p-3 max-h-56 overflow-y-auto scrollbar-thin whitespace-pre-wrap font-mono">
            {stage.output}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
