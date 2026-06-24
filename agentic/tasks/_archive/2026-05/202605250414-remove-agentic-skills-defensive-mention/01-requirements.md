# 需求分析（S 级摘要）

## 任务信息

- Task ID: 202605250414-remove-agentic-skills-defensive-mention
- 日期: 2026-05-25
- 任务级别: S（单文件 4 行改动）

## 背景

上一轮（task `202605250339-agentic-bucket-and-agents-md-shim`）按 codex 拍板
**没有创建** `agentic/skills/` 目录，并在 `agentic/README.md` 加了一句防御性
警告"不要写到 agentic/skills/（本目录刻意不建...）"防止未来误建。

用户反思后认为：既然目录不存在，**反复提及一个不存在的位置反而是噪音**，
也可能引起读者"为什么强调这个？"的好奇而误建。

## 目标

把 `agentic/README.md` 中关于 `agentic/skills/` 的"反向禁令"措辞改为
"正向指引"：直接告诉 dev-time skill 应该去哪（`.claude/skills/` 或
`.agents/skills/`），不提及不该去哪。

## 输出

`agentic/README.md` 三条职责规则的措辞调整：

- 之前："dev-time skill 写到 `.claude/skills/`，**不要**写到 `agentic/skills/`（本目录刻意不建...）"
- 现在："dev-time skill 写到 `.claude/skills/`（单工具）或 `.agents/skills/`（vendor-neutral 多工具共享）"

另外两条规则同步去掉"**不要**" 的反向措辞。

## 验收

- VC1: `agentic/README.md` 不再含 `agentic/skills/` 字符串
- VC2: 三条规则全部用正向指引措辞
