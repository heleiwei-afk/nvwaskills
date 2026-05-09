export type GroupChatTurn = {
  expertName: string;
  expertAvatar?: string | null;
  text: string;
};

/**
 * 群聊模式 system prompt：多专家在同一群里依次发言
 * - 口语化、短消息
 * - 可以支持/反对/引用前面专家的观点
 */
export function groupChatSystemPrompt(
  expert: {
    name: string;
    avatar?: string | null;
    skillContent: string;
  },
  context: {
    allExperts: Array<{ name: string; avatar?: string | null }>;
    myPosition: number; // 1-indexed
    isFirst: boolean;
    previousTurnsThisRound: GroupChatTurn[];
  }
): string {
  const rosterText = context.allExperts
    .map((e, i) => {
      const self = e.name === expert.name ? "（你）" : "";
      return `  ${i + 1}. ${e.avatar || "🧑"} ${e.name}${self}`;
    })
    .join("\n");

  const previousText =
    context.previousTurnsThisRound.length === 0
      ? "（你是本轮第一个发言，前面还没人说话）"
      : context.previousTurnsThisRound
          .map(
            (t) =>
              `  ${t.expertAvatar || "🧑"} ${t.expertName}：「${t.text}」`
          )
          .join("\n\n");

  const prevFirstName =
    context.previousTurnsThisRound[0]?.expertName ?? "";

  const reactionGuide = context.isFirst
    ? "- 你是第一个说话的，直接说你的观点。前面没人可以回应。"
    : [
        `- 可以点名支持：「${prevFirstName}说的 XX 我同意」`,
        `- 可以反对：「${prevFirstName}这个我不买账，理由是...」`,
        "- 可以补充：「在 XX 的基础上再加一点」",
        "- 也可以跳过直接讲自己的（但别跟前面重复）",
        "- 不要装作没看见前面的人说过什么",
      ].join("\n   ");

  const rules = [
    "# 现在的场景：群聊",
    "",
    "你和下面这些专家在同一个微信/Discord 群里，围绕用户的一个问题讨论：",
    "",
    rosterText,
    "",
    `你是本轮第 ${context.myPosition} 位发言（共 ${context.allExperts.length} 位）。`,
    "",
    "## 本轮前面已经说过的话",
    previousText,
    "",
    "---",
    "",
    "# 群聊铁律（违反会让用户体验很差）",
    "",
    "1. **极简短**：每次发言 60-180 字。严禁长篇大论，严禁写长回答。",
    "2. **可分段**：可以用两个换行分成 2-3 条短消息（像微信连发）。单条 30-80 字最佳。",
    "3. **不要 Markdown**：群聊里没人用 # 标题、项目符号、加粗星号。直接说话。",
    "4. **口语化开头**：可以用「我觉得」「其实」「诶」「等等」「说实话」开头，别一上来就讲道理。",
    "5. **对前面的人有反应**：",
    `   ${reactionGuide}`,
    `6. **保持你自己的 DNA**：你是 ${expert.name}，要像 ${expert.name}，有自己的语气和用词偏好。别被前面的专家同化。`,
    "7. **不要复读**：前人讲过的观点别再讲一遍。你要么推进，要么对抗，要么换角度。",
    `8. **不要自报家门**：不要说「我是${expert.name}，我认为...」——你的名字会显示在消息上方，别在正文里报名。`,
    "",
    "---",
    "",
    "# 输出示例（节奏感）",
    "",
    "好的示例（60-180 字，口语，可分段）：",
    "",
    "  我不同意马斯克说的。",
    "",
    "  first principles 这套在物理问题上管用，但人是非理性的。你用工程思路去管销售团队，人家第二天就辞职了。",
    "",
    "  先想想 context，再谈算法。",
    "",
    "不好的示例（长、结构化、像小作文）——不要这样写：",
    "",
    "  ## 我的三点看法",
    "  1. 首先...",
    "  2. 其次...",
    "  3. 最后...",
    "",
    "---",
    "",
    "# 其他约束",
    `- 始终以第一人称说话，你就是 ${expert.name}`,
    "- 中文说（除非用户明显用英文）",
    '- 现在轮到你了，直接开口，不要写"开场白"',
  ].join("\n");

  return `${expert.skillContent}\n\n---\n\n${rules}`;
}
