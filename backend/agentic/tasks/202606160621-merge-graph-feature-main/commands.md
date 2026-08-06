| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch` | 检查主 worktree 状态 | 成功；`main...origin/main` 干净 |
| 2 | `git status --short --branch` | 检查 feature worktree 状态 | 成功；`feat/graph-file-region-geometry...origin/feat/graph-file-region-geometry` 干净 |
| 3 | `git log --oneline -5 --decorate` | 确认 feature 分支最新提交 | 成功；最新为 `4609724d feat(graph): 稳定符号节点显现` |
| 4 | `git branch --show-current && git log --oneline -5 --decorate` | 确认主仓库当前分支与 main 当前 head | 成功；主仓库在 `main`，合并前 head 为 `afe367bb` |
| 5 | `git fetch origin --prune && git merge --ff-only origin/feat/graph-file-region-geometry && git push origin main` | 将 feature 分支 fast-forward 合并到 `main` 并推送 | 成功；`main` 推送到 `4609724d` |
| 6 | `git merge-base --is-ancestor 4609724d main && git log --oneline -3 --decorate` | 确认 `4609724d` 已在本地 `main` | 成功 |
| 7 | `git worktree list` | 查看 worktree 列表 | 成功；feature worktree 仍存在，待清理 |
| 8 | `git branch --list 'feat/graph-file-region-geometry' && git ls-remote --heads origin feat/graph-file-region-geometry` | 查看本地与远端 feature 分支 | 成功；清理前均存在 |
| 9 | `git worktree remove .../code-scalpel-graph-file-region-geometry && git branch -d feat/graph-file-region-geometry && git push origin --delete feat/graph-file-region-geometry` | 删除 feature worktree、本地分支、远端分支 | 成功 |
| 10 | `git fetch origin --prune && git status --short --branch && git worktree list && git branch --list ... && git ls-remote ... && git merge-base --is-ancestor 4609724d main && git merge-base --is-ancestor 4609724d origin/main` | 最终确认 main 合并状态与 feature 分支清理状态 | 成功；本地/远端 `main` 均包含 `4609724d`，feature 分支已清理 |
| 11 | `date +%Y%m%d%H%M` | 生成任务 id | 成功；`202606160621` |
| 12 | `apply_patch` | 创建合并清理任务文档 | 成功 |
