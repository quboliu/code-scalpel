# 命令与工具记录

## 文档信息

- Task ID: 202605220856-worktree-branch-check
- 日期: 2026-05-22

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M && date +%F` | 获取本次查询任务的时间前缀与日期 | ✅ 返回 `202605220856` 与 `2026-05-22` |
| 2 | `git worktree list --porcelain` | 查看所有 Git 注册 worktree、分支、HEAD 和锁定状态 | ✅ 找到 5 个 worktree |
| 3 | `find .claude/worktrees -maxdepth 2 -type d -print 2>/dev/null \| sort` | 检查 `.claude/worktrees` 下的实际目录 | ✅ 发现 3 个 agent worktree 目录 |
| 4 | `git status --short --branch` | 查看主 worktree 当前分支与脏文件状态 | ✅ `main` 与 `origin/main` 持平，有未跟踪本地目录和查询文档 |
| 5 | `git worktree list --porcelain \| awk ... \| while ...` | 逐个 worktree 查看 `status`、最新 commit、相对 `origin/main` 的 ahead/behind | ✅ 5 个 worktree 状态已确认 |
| 6 | `mkdir -p docs/change/202605220856-worktree-branch-check` | 创建本次查询任务交付目录 | ✅ 目录已创建 |
| 7 | `apply_patch` | 新增本次查询的 `05-delivery.md` 与 `commands.md` | ✅ 文档已落盘 |
| 8 | `git add docs/change/202605220856-worktree-branch-check` | 暂存本次查询交付文档 | ✅ 已暂存本任务文档 |
| 9 | `git status --short` | 检查暂存后工作区状态 | ✅ 本任务文档已暂存，另有既有未跟踪本地目录与上一次查询文档 |
| 10 | `git status --short && git diff --cached --stat` | 检查暂存范围 | ✅ 暂存范围仅包含本次查询任务 2 个文档 |
| 11 | `git add docs/change/202605220856-worktree-branch-check/commands.md` | 重新暂存命令记录更新 | ✅ 已暂存 |
| 12 | `git commit -m "docs(change): record worktree branch check" -m "task: 202605220856-worktree-branch-check"` | 提交本次查询交付文档 | ✅ 提交成功 |
| 13 | `git push origin main` | 推送本次查询交付文档 | ✅ 推送成功 |
