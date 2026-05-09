import Anthropic from "@anthropic-ai/sdk";

export const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY ?? "",
  baseURL: process.env.ANTHROPIC_BASE_URL || undefined,
});

export const CLAUDE_MODEL =
  process.env.CLAUDE_MODEL ?? "claude-sonnet-4-5-20250929";

/**
 * 判断当前模型是否接受 `temperature` 参数
 * Claude Opus 4 及以上不再支持 temperature
 * 如果未来有新模型也拒绝 temperature，在此扩展黑名单
 */
export function supportsTemperature(model: string = CLAUDE_MODEL): boolean {
  // 匹配 claude-opus-4-xxx 以及 opus-4-xxx（第三方代理可能不带 claude- 前缀）
  if (/opus-4/i.test(model)) return false;
  // 未来扩展示例：
  // if (/opus-5/i.test(model)) return false;
  return true;
}

/**
 * 流式调用 Claude，返回可读流（SSE 格式）
 * temperature 仅在模型支持时才传
 */
export async function streamClaude({
  system,
  messages,
  maxTokens = 8192,
  temperature = 0.7,
}: {
  system: string;
  messages: Array<{ role: "user" | "assistant"; content: string }>;
  maxTokens?: number;
  temperature?: number;
}) {
  const stream = await anthropic.messages.stream({
    model: CLAUDE_MODEL,
    max_tokens: maxTokens,
    system,
    messages,
    ...(supportsTemperature() ? { temperature } : {}),
  });
  return stream;
}
