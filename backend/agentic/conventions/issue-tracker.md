# 议题跟踪器：GitHub Issues

本仓库的议题（issues）和 PRD 一律存放在 GitHub Issues 中，仓库为 `quboliu/code-scalpel`。所有操作通过 `gh` CLI 完成。

## 与本仓库其它流程的关系

- **议题（GitHub Issues）**：用于工单流转、需求收集、Bug 上报、PRD。由 `to-issues` / `triage` / `to-prd` / `qa` 等技能读写。
- **变更档案（`agentic/tasks/<task-id>/`）**：本仓库 `CLAUDE.md` 强制要求的"先分析、后设计、再实施、再验证、最后闭环"五份交付文档。任务实际落地时仍走该流程，议题里可引用对应 `task-id`。

两套机制**不互斥**：议题是入口与状态机，`agentic/tasks/` 是落地档案。

## 操作约定

仓库由 `git remote -v` 推断，`gh` CLI 在 clone 目录内会自动识别，无需显式传 `--repo`。

- **创建议题**：`gh issue create --title "..." --body "..."`，多行正文用 heredoc。
- **查看议题**：`gh issue view <number> --comments`，按需用 `jq` 过滤评论并拉取标签。
- **列出议题**：`gh issue list --state open --json number,title,body,labels,comments --jq '[.[] | {number, title, body, labels: [.labels[].name], comments: [.comments[].body]}]'`，按需加 `--label` / `--state` 过滤。
- **评论**：`gh issue comment <number> --body "..."`
- **打/撤标签**：`gh issue edit <number> --add-label "..."` / `--remove-label "..."`
- **关闭**：`gh issue close <number> --comment "..."`

## 当技能说"发布到议题跟踪器"

创建一个 GitHub Issue。如果对应 `task-id` 已有 `agentic/tasks/<task-id>/` 目录，应在 issue 正文中加一行 `task: <task-id>` 互链。

## 当技能说"拉取相关工单"

执行 `gh issue view <number> --comments`。
