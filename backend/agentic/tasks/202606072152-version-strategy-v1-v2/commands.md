# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git tag --sort=version:refname` | 查看当前本地 tag 列表 | 成功，发现 `backup-202603201945-pre-push`、`v1.0`、`v1.1.0-p1`、`v1.2.0-mvp`、`v1.3.0`、`v1.3.1`、`v19-volume-perspective` |
| 2 | `git branch -a --sort=refname` | 查看本地与远端分支布局 | 成功，当前分支为 `main`，远端有多个 `feat/*` 与 `fix/*` 分支 |
| 3 | `git status -sb` | 查看工作区状态 | 成功，`main...origin/main` 无 ahead/behind；存在若干未跟踪任务目录 |
| 4 | `date +%Y%m%d%H%M` | 生成本次任务时间前缀 | 成功，得到 `202606072152` |
| 5 | `git for-each-ref --sort=creatordate --format='%(refname:short) %(objectname:short) %(creatordate:iso8601) %(subject)' refs/tags` | 查看 tag 指向与创建信息 | 成功，确认多个早期 `v1` tag 指向旧里程碑提交 |
| 6 | `git log -1 --format=%H%n%h%n%ci%n%s main` | 查看当前 `main` 最新提交 | 成功，当前提交为 `0000acfdd033213f216e730dac079096b2edd7aa` |
| 7 | `git ls-remote --tags origin` | 查看远端 tag 状态 | 成功，远端主要有 `v1.0`、`v1.3.0`、`v1.3.1` |
| 8 | `mkdir -p agentic/tasks/202606072152-version-strategy-v1-v2` | 创建本次任务目录 | 成功 |
| 9 | `apply_patch` | 新增本次策略咨询交付记录与命令记录 | 成功 |
