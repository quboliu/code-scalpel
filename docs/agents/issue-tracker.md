# Issue tracker：GitHub Issues

Code Scalpel 的 Issue 与 PRD 统一存放在私有仓库 `quboliu/code-scalpel` 的 GitHub Issues。所有远端操作使用 `gh` CLI。

## 与任务档案的关系

- **GitHub Issue**：需求、Bug、PRD 和 triage 状态的入口。`to-issues`、`triage` 与 `to-prd` 等技能在此读写。
- **`agentic/tasks/<task-id>/`**：实施期的需求、现状、设计、验证与闭环档案。

两者职责不同，不互相替代。Issue 对应到已存在的任务档案时，在 Issue 正文加上 `task: <task-id>` 互链。

## 身份与权限前置

本仓是私有仓库。执行任何 Issue 读写前，先用只读命令确认当前 `gh` 身份能够访问目标仓库：

```bash
gh auth status
gh repo view quboliu/code-scalpel --json nameWithOwner,isPrivate,url
```

若 active account 无权但本机已有具权账号，仅对当次进程指定该账号的 token；不因一次任务擅自切换全局 active account，也不在日志或文档中输出 token。

## 操作约定

- 创建：`gh issue create --repo quboliu/code-scalpel --title "..." --body "..."`。多行正文使用 heredoc 或 body file。
- 读取：`gh issue view <number> --repo quboliu/code-scalpel --comments`。
- 列表：`gh issue list --repo quboliu/code-scalpel --state open --json number,title,body,labels,comments`。
- 评论：`gh issue comment <number> --repo quboliu/code-scalpel --body "..."`。
- 增删标签：`gh issue edit <number> --repo quboliu/code-scalpel --add-label "..."` / `--remove-label "..."`。
- 关闭：`gh issue close <number> --repo quboliu/code-scalpel --comment "..."`。

当技能要求「发布到 issue tracker」时，创建 GitHub Issue；当技能要求「读取相关 ticket」时，读取相应 Issue 及其评论与标签。
