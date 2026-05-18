# 交付总结与闭环：Agent Skills 仓库级配置

- Task ID: 202605171030-agent-skills-config-setup
- 日期: 2026-05-17
- 级别: S 级

## 改了什么

- `docs/agents/issue-tracker.md` — 声明本仓库议题走 GitHub Issues（`quboliu/code-scalpel`），并明确与 `docs/change/<task-id>/` 变更档案的职责边界
- `docs/agents/triage-labels.md` — 五个 triage 角色 → GitHub 标签字符串映射（沿用默认名），附首次使用前需补建的 4 个标签的 `gh label create` 命令
- `docs/agents/domain.md` — 单上下文布局声明（根目录一份 `CONTEXT.md` + `docs/adr/`，按需产出），含未来切多上下文的升级路径
- `CLAUDE.md` 末尾追加 `## Agent skills` 段落，索引上述三份配置

## 为什么这么改

Matt Pocock 系列工程 skills（`to-issues` / `triage` / `to-prd` / `improve-codebase-architecture` / `diagnose` / `tdd` / `grill-with-docs` 等）依赖仓库根级配置来知道议题走哪里、标签叫什么、领域文档放哪。本任务一次性把这些约定落盘，避免每次技能调用都临时推断。

## 闭环验收

- 三份 `docs/agents/*.md` 落盘且彼此引用关系正确
- `CLAUDE.md` 索引段指向三份文件
- 远端仓库 `wontfix` 标签已存在；另外 4 个标签在首次用 `triage` skill 时按 `triage-labels.md` 提供的 `gh label create` 命令补建

## 遗留与后续

- `CONTEXT.md` 和 `docs/adr/` 尚未落地——按 `domain.md` 约定，由 `/grill-with-docs` 在术语或决策真正需要时按需产出，本任务不预先建空文件
- 如未来需要切到多上下文（draw-v2 / knowledge-graph / code-scalpel 各一份 CONTEXT），需更新 `docs/agents/domain.md` 到多上下文版本
