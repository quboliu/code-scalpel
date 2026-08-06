# 05 交付总结与闭环（豁免任务·纯文档）

## 任务目标

为本机已安装的 Matt Pocock 工程 skills 套件写一份完整使用指南，落盘到 docs 目录。

## 结论

新增 [`docs/guides/matt-pocock-skills-guide.md`](../../../docs/guides/matt-pocock-skills-guide.md)：

- 厘清「Matt Pocock skills」是一**组**工程 skill（非单个），装在用户级 `~/.claude/skills/`，
  与本仓库 `skills/`（产品内置 skill）命名空间独立。
- 逐个照实描述 14 个 skill（取自各 SKILL.md frontmatter），按工作流分组：
  配置入口 / 规划对齐 / 计划→议题 / 实现质量 / 协作元能力。
- 给出推荐串联工作流、依赖关系速查、一句话速查表。

## 关键发现

- **本仓库已配置过这套 skill 的入口**（`setup-matt-pocock-skills` 的变体输出）：
  配置落在 `agentic/conventions/{issue-tracker,triage-labels,domain}.md`（而非默认 `docs/agents/`），
  `AGENTS.md`/`CLAUDE.md` 第 244 行已有 `## Agent skills` 块。issue tracker = GitHub
  `quboliu/code-scalpel`，五标签 canonical，单上下文 `CONTEXT.md`（懒创建）+ `docs/adr/`。
  → 日常无需重跑入口 skill，已能读到正确上下文。
- `setup-matt-pocock-skills` 标 `disable-model-invocation: true`，只能人手动触发。
- 指南强调：这些 skill 与本仓库 `agentic/tasks/` 五文档强制工作流**并存不替代**；
  `to-prd`/`to-issues`/`triage` 会用 `gh` 动真实 GitHub Issues，属外发动作需确认。

## 备注

豁免全流程（纯文档、不涉及代码/配置变更），按 AGENTS.md 要求补此一段式 `05-delivery.md`。
