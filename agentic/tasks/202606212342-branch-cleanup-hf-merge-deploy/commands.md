# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git branch -vv --sort=-committerdate` / `git branch -r` / `git worktree list` | 扫描本地/远端分支与 worktree | 20 本地 + 多远端 + 13 prunable worktree |
| 2 | `git rev-list --left-right --count origin/main...<b>` + `git merge-base --is-ancestor` | 逐分支算 ahead/behind 与 tip 合并状态 | 区分已合并/未合并 |
| 3 | `git diff --diff-filter=A --name-only` + `git cat-file -e origin/main:<f>` | squash 合并检测（新增文件是否已在 main） | ua-cards 系列判定已合并 |
| 4 | `git merge-base --is-ancestor <b> feat/homepage-hf-redesign` | 判定 font-copy-polish/anatomy 是否被 HF 分支吸收 | font-copy-polish 是祖先、anatomy 否 |
| 5 | `git worktree prune -v` | 清失效 worktree 注册项 | 移除 18 项 |
| 6 | `git branch -D <18 分支>` | 删 A/B/C 桶已合并/废弃本地分支 | 全部删除 |
| 7 | `ls` / `cat .git`(worktree) / `du -sh` | 核查孤立 worktree 目录归属与体积 | 确认旧路径整体移动 |
| 8 | `GIT_INDEX_FILE=… git read-tree/diff-index/ls-files --others` | 临时索引扫描各孤立 worktree 的未提交/未跟踪改动 | 16 干净、anatomy+linear 有未提交 |
| 9 | `rm -rf <16 孤立目录>` | 删干净孤立 worktree 目录 | 回收约 18GB；temp-job 命中 root-owned 残留 |
| 10 | `sudo rm -rf code-scalpel-temp-job-path-filenames`（用户在会话内执行） | 删 root-owned `deployments/.data/server-memories` 残留 | 成功 |
| 11 | `git push origin --delete <11 远端分支>` | 删已合并 + D 组远端分支 | 全部删除 |
| 12 | `git cherry-pick 7daecf92` | 抢救 ui-replicate skill/playbook 进 HF 分支 | 提交 `3dd26f4c` |
| 13 | `cp -r .../ui-redesign-linear/agentic/tasks/…` + `git add` + `git commit` | 抢救 linear 任务文档/截图归档 | 提交 `ac094a0a`（20 文件）|
| 14 | `git remote set-url origin git@gh-ha:quboliu/code-scalpel.git` | 更新 origin 到新 owner 路径 | 成功 |
| 15 | `git ls-remote origin -h refs/heads/main` | 验证新地址连通、无重定向警告 | 返回 `9a599265` |
| 16 | `git status` / `git diff` / `file server` / `du -sh` | 核查合并前未提交改动与 stray `server` | server = 63MB ELF aarch64 二进制 |
| 17 | Edit `.gitignore` 增 `/server` | 忽略本地 build 残留二进制 | 成功 |
| 18 | `git add <legit paths>` + `git commit` | 收口待提交改动（排除 server） | 提交 `82c70f3b` |
| 19 | `git checkout main` + `git merge --ff-only feat/homepage-hf-redesign` | fast-forward 合并 HF 分支 | `9a599265 → 82c70f3b` 无冲突 |
| 20 | `git branch -d feat/homepage-hf-redesign` | 删已合并 HF 分支 | 成功 |
| 21 | `git push origin main` | 推送 main 到 origin | `9a599265..82c70f3b` |
| 22 | `bash scripts/deploy-frontend-cached.sh` | 缓存增量重建 frontend + recreate 容器 | 镜像层全 cache、容器 recreate Started |
| 23 | `docker ps` / `docker port` / `curl -w '%{http_code}'` | frontend 容器健康 + HTTP 冒烟 | 容器 Up、`/` 等 5 路由全 200 |
| 24 | `curl -s localhost:3000/ \| grep` + `docker logs` | 确认真实 HF 内容渲染、无错误边界 | title/nav/codeset 齐全、`✓ Ready in 65ms` |

> 说明：纯查看类命令（多次 `ls`/`git log`/`docker ps` 复核）已省略；关键构建、删除、合并、部署、验证命令均如实记录，含 root-owned 残留这一失败-需提权场景。
