# 交付总结（S 级摘要）

## 任务信息

- Task ID: 202605250414-remove-agentic-skills-defensive-mention
- 日期: 2026-05-25
- 任务级别: S

## 改了什么

`agentic/README.md` "职责互不重叠" 三条规则从"正面指引 + 反向禁令"改为纯正面指引：

| 之前 | 现在 |
| --- | --- |
| dev-time skill 写 `.claude/skills/`，不要写 `agentic/skills/` | dev-time skill 写 `.claude/skills/` 或 `.agents/skills/` |
| 产品 skill 写根 `skills/`，不要写 `agentic/` | 产品 skill 写根 `skills/` |
| 协作流程文档写 `agentic/`，不要散落 `docs/` | 协作流程文档写 `agentic/` |

净增 0 行（4 行改 4 行）。

## 为什么这么改

上一轮"刻意不建 + 防御性警告"做法在用户复审后被认为是噪音：

- `agentic/skills/` 物理上不存在
- 反复提及一个不存在的位置反而引起读者好奇 ("为什么强调这个？")
- 正面措辞更简洁：直接告诉去哪 > 列举不去哪

## 验收

| VC | 结果 |
| --- | --- |
| VC1: agentic/README.md 无 `agentic/skills/` 字符串 | ✅ |
| VC2: 三条规则全部正向措辞 | ✅ |

## 历史 task 文档保留旧措辞

上一轮 task `202605250339-...` 的 01/02/03/04/05/commands 中含 `agentic/skills/`
讨论是"当时的现状描述"（codex 否决了它），保留作为历史叙述，不批量改写。
