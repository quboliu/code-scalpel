# commands.md — 202607262224-stale-branch-cleanup

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `update_plan` | 建立取证、worktree 检查、删除与复核计划 | 成功 |
| 2 | `git status --porcelain=v2 --branch`、`git ls-remote --symref origin HEAD 'refs/heads/*'`、`git worktree list --porcelain` | 核对主分支、实时远端与 worktree | 成功 |
| 3 | `git rev-list --left-right --count main...<branch>` | 检查三个候选分支相对 `main` 的独有提交 | 分别为 `63 0`、`131 0`、`139 0` |
| 4 | `gh pr list --repo quboliu/code-scalpel ...` | 查询开放 PR | 失败：本机 GitHub API 凭证返回 HTTP 401 |
| 5 | `curl .../pulls?state=open... \| jq ...` | 尝试无凭证 REST 查询开放 PR | 失败：私有仓库返回 HTTP 404 |
| 6 | `git ls-remote origin 'refs/pull/*/head' 'refs/pull/*/merge'` | 用 SSH 可访问远端核对候选 tip 是否对应 PR head ref | 成功；三个候选 SHA 均无匹配 |
| 7 | 附属 worktree 的 `git rev-parse`、`git status`、`git clean -ndx`、`git submodule status --recursive` | 核对身份、工作区、忽略项与 submodule | 成功；工作区干净、无 submodule，仅 `.codex/` |
| 8 | `rg --files --hidden .codex`、`du -sh .codex`、`stat ... .codex`、`find .codex ...` | 确认忽略目录没有需保留内容 | `.codex/` 为空目录 |
| 9 | `git worktree remove -- '<绝对路径>/feat/graph-explorer-api'` | 非强制移除干净附属 worktree | 成功 |
| 10 | `git branch -d feat/studio-nodes feat/graph-explorer-support feat/graph-explorer-api` | 用合并保护删除本地分支 | 成功 |
| 11 | `git push origin --delete feat/studio-nodes feat/graph-explorer-support feat/graph-explorer-api` | 删除远端分支 | 成功；pre-push `make gate` 全绿 |
| 12 | 最终 `git status`、`git for-each-ref`、`git ls-remote`、`git worktree list`、`test ! -e <worktree>` | 闭环复核 | 成功；只剩同步且干净的 `main` 与主 worktree |
| 13 | `date`、`rg`、`git show`、`apply_patch` | 读取任务格式并补齐审计文档 | 成功 |
| 14 | `git diff --check`、`git status --short` | 文档提交前检查 | 通过 |
| 15 | `git add ... && git commit` | 提交本次审计记录 | 成功 |
| 16 | `git push origin main` | 推送审计记录 | 成功；pre-push `make gate` 通过 |
| 17 | 最终 `git status` 与实时远端 refs 核对 | 确认交付后状态 | 通过 |
