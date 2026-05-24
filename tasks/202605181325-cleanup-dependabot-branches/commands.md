# 命令与工具记录

## 文档信息

- Task ID: 202605181325-cleanup-dependabot-branches
- 日期: 2026-05-18

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status` / `git log --oneline -3` / `git remote -v` / `git worktree list` | 核对主 worktree、main 分支与 HEAD | 通过；main @ 6d9ad32 |
| 2 | `git fetch --all --prune` | 拉取远端最新状态 | 通过 |
| 3 | `git branch -r \| grep dependabot` | 拿到 16 个 dependabot 远端分支清单 | 通过 |
| 4 | `gh pr list --state all --limit 100 --json number,title,headRefName,state,mergeable,mergeStateStatus,statusCheckRollup --jq ...` | 拿到全部 dependabot PR state + CI 状态 | 通过；得到 16 OPEN + 8 历史 CLOSED |
| 5 | `gh pr close <N> --comment "<CONFLICT 文案>"`（N=9,20,21,24） | 关闭 4 个 CONFLICTING PR | 通过（#9 #24 首次 GraphQL 超时，重试成功） |
| 6 | `gh pr close <N> --comment "<CI 失败文案>"`（N=1,2,4,5,7,14,15,17,18,19,22,23） | 关闭 12 个 CI 失败 PR | 通过（#7 #14 首次超时，重试成功） |
| 7 | `for b in $BRANCHES; do git push origin --delete "$b" \|\| true; done`（启动后中断） | 尝试手动删除分支；前 8 个 GitHub 已自动删；第 9 个起 ssh.github.com 网络超时 | 部分失败但非致命；改走步骤 8 |
| 8 | `git fetch --prune` | 一次性同步全部远端删除 | 通过；输出 16 行 `[deleted]` |
| 9 | `git branch -r \| grep dependabot \| wc -l` | 终态核对 | 通过；返回 0 |
| 10 | `gh pr list --state open --json headRefName --jq '.[] \| select(.headRefName \| startswith("dependabot/"))'` | 核对无 OPEN dependabot PR | 通过；返回空 |

## 工具记录

- `gh` CLI（GraphQL API 偶发超时，重试后成功）
- `git`（fetch/push/branch）

## 失败/异常

- `gh pr close` 4 次 GraphQL i/o timeout → 逐个重试 1 次解决，未影响结果
- `git push origin --delete <branch>` 大量返回 `remote ref does not exist` → 实际是 GitHub auto-delete-on-close 已经先删了，属于预期幂等
- ssh.github.com:443 连接超时 → 改用默认 ssh:22 的 `git fetch --prune` 绕开
