# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git fetch origin main --tags` | 刷新远端 `main` 与 tag 状态 | 成功 |
| 2 | `git status -sb` | 确认当前分支与工作区状态 | 成功，`main...origin/main` 无 ahead/behind，并发现既有未跟踪任务目录 |
| 3 | `date +%Y%m%d%H%M` | 生成本次任务目录时间前缀 | 成功，得到 `202606072200` |
| 4 | `git log -1 --format=%H%n%h%n%ci%n%s main` | 确认当前 `main` 提交 | 成功，当前提交为 `0000acfdd033213f216e730dac079096b2edd7aa` |
| 5 | `git tag --sort=version:refname` | 查看本地 tag 列表 | 成功 |
| 6 | `git for-each-ref --format='%(refname:short) %(objecttype) %(objectname:short) %(creatordate:iso8601) %(subject)' refs/tags` | 查看本地 tag 类型、对象与说明 | 成功 |
| 7 | `git ls-remote --tags origin` | 查看远端 tag 列表 | 成功，远端存在 `v1.0`、`v1.3.0`、`v1.3.1` |
| 8 | `for t in ...; do printf ...; done` | 记录旧 tag 解引用后的提交哈希 | 成功 |
| 9 | `mkdir -p agentic/tasks/202606072200-retag-v1-release-line` | 创建本次任务目录 | 成功 |
| 10 | `apply_patch` | 新增需求、现状、方案与命令记录 | 成功 |
| 11 | `for t in v0.1.0 ... v1.0.0; do git rev-parse ...; done` | 检查目标 tag 是否已存在 | 成功，目标 tag 均不存在 |
| 12 | `git show-ref --verify --quiet refs/heads/release/1.x; printf ...` | 检查本地 `release/1.x` 是否已存在 | 成功，返回不存在 |
| 13 | `git ls-remote --heads origin release/1.x` | 检查远端 `release/1.x` 是否已存在 | 成功，无输出，表示不存在 |
| 14 | `git tag -a ...` 与 `git branch release/1.x v1.0.0` | 创建新 tag 与本地维护分支 | 成功 |
| 15 | `for t in v0.1.0 ... v1.0.0; do printf ...; done` | 验证新 tag 指向 | 成功，所有新 tag 指向预期提交 |
| 16 | `git rev-parse release/1.x` | 验证本地维护分支指向 | 成功，指向 `0000acfdd033213f216e730dac079096b2edd7aa` |
| 17 | `git rev-parse v1.0.0^{commit}` | 验证 `v1.0.0` 指向 | 成功，指向 `0000acfdd033213f216e730dac079096b2edd7aa` |
| 18 | `git tag -d v1.0 v1.1.0-p1 v1.2.0-mvp v1.3.0 v1.3.1 v19-volume-perspective` | 删除旧本地 tag | 成功 |
| 19 | `git tag --sort=version:refname` | 验证本地 tag 列表 | 成功，本地显示新 tag，不再显示旧 tag |
| 20 | `for t in v1.0 ... v19-volume-perspective; do git rev-parse ...; done` | 验证旧本地 tag 已删除 | 成功，旧 tag 均 missing |
| 21 | `git show-ref --heads release/1.x` | 验证本地维护分支存在 | 成功 |
| 22 | `git status -sb` | 检查工作区状态 | 成功，只有任务文档类未跟踪目录 |
| 23 | `git push origin :refs/tags/v1.0 :refs/tags/v1.3.0 :refs/tags/v1.3.1` | 删除远端旧发布 tag | 成功，远端删除三个旧 tag；GitHub 返回仓库迁移提示但不影响操作 |
| 24 | `git push origin v0.1.0 v0.2.1 v0.3.0 v0.4.0 v0.4.1 milestone/homepage-volume-perspective v1.0.0 release/1.x` | 推送新 tag 与远端维护分支 | 成功 |
| 25 | `git ls-remote --tags origin` | 验证远端 tag 列表 | 成功，远端显示新 tag 与解引用提交 |
| 26 | `git ls-remote --heads origin release/1.x main` | 验证远端 `main` 与 `release/1.x` | 成功，两者均指向 `0000acfdd033213f216e730dac079096b2edd7aa` |
| 27 | `for t in v1.0 ... v19-volume-perspective; do git ls-remote ...; done` | 验证远端旧 tag 不存在 | 成功，旧 tag 均 remote_missing |
| 28 | `for t in v0.1.0 ... v1.0.0; do git ls-remote ...; done` | 验证远端新 tag 存在 | 成功，新 tag 均 remote_exists |
| 29 | `git fetch origin release/1.x:refs/remotes/origin/release/1.x && git branch --set-upstream-to=origin/release/1.x release/1.x` | 拉取远端维护分支引用并设置本地跟踪 | 成功 |
| 30 | `git branch -vv --list main release/1.x` | 验证本地分支跟踪关系 | 成功，`release/1.x` 跟踪 `origin/release/1.x` |
| 31 | `git status -sb` | 最终工作区状态检查 | 成功，当前仍在 `main`，存在任务文档未跟踪目录 |
| 32 | `git rev-parse main release/1.x v1.0.0^{commit}` | 最终验证 `main`、`release/1.x`、`v1.0.0` 指向一致 | 成功，三者均为 `0000acfdd033213f216e730dac079096b2edd7aa` |
| 33 | `git status -sb` | 文档补齐后的最终状态检查 | 成功，`main...origin/main` 无 ahead/behind；未跟踪项为任务文档目录 |
| 34 | `git status -sb` | 回答用户“所有任务是否完成”前的状态复核 | 成功，`main...origin/main` 无 ahead/behind；未跟踪项为任务文档目录 |
| 35 | `git rev-parse main release/1.x v1.0.0^{commit}` | 再次复核正式版本基线与维护分支是否一致 | 成功，三者均为 `0000acfdd033213f216e730dac079096b2edd7aa` |
| 36 | `git tag --sort=version:refname` | 再次复核本地 tag 列表 | 成功，显示 `backup-202603201945-pre-push`、`milestone/homepage-volume-perspective`、`v0.1.0`、`v0.2.1`、`v0.3.0`、`v0.4.0`、`v0.4.1`、`v1.0.0` |
