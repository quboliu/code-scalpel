# Issue tracker：GitHub

本仓库的 issues 与 PRD 都以 GitHub Issues 形式存放在 `quboliu/code-scalpel`。所有操作统一使用 `gh` CLI。

## 操作约定

- **创建 issue**：`gh issue create --title "..." --body "..."`，多行 body 使用 heredoc。
- **查看 issue**：`gh issue view <number> --comments`，必要时用 `jq` 过滤评论并附带 labels。
- **列出 issues**：`gh issue list --state open --json number,title,body,labels,comments --jq '[.[] | {number, title, body, labels: [.labels[].name], comments: [.comments[].body]}]'`，配合 `--label` / `--state` 过滤。
- **评论 issue**：`gh issue comment <number> --body "..."`
- **增减 label**：`gh issue edit <number> --add-label "..."` / `--remove-label "..."`
- **关闭 issue**：`gh issue close <number> --comment "..."`

`gh` 会从 `git remote -v` 自动推断仓库，在 clone 内执行无需显式指定。

## 当 skill 说「发布到 issue tracker」

创建一个 GitHub issue。

## 当 skill 说「拉取相关工单」

执行 `gh issue view <number> --comments`。
