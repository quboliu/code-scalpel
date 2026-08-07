# Issue tracker：GitHub

本仓的 Issue 与 PRD 存放在 `quboliu/code-scalpel` 的 GitHub Issues。所有操作使用 `gh` CLI，并在 monorepo 内执行，让 `gh` 从 Git remote 自动识别仓库。

## 约定

- 创建：`gh issue create --title "..." --body "..."`；多行正文使用 heredoc。
- 读取：`gh issue view <number> --comments`，并按任务需要一并取得标签。
- 列表：`gh issue list --state open --json number,title,body,labels,comments`，按需加 `--label` 与 `--state`。
- 评论：`gh issue comment <number> --body "..."`。
- 增删标签：`gh issue edit <number> --add-label "..."` 或 `--remove-label "..."`。
- 关闭：`gh issue close <number> --comment "..."`。

当技能要求“发布到 issue tracker”时，创建 GitHub Issue；当技能要求“读取相关 ticket”时，运行 `gh issue view <number> --comments`。
