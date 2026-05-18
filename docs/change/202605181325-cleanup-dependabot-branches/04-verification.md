# 04 部署与验证 — dependabot 批量清理

## 文档信息

- Task ID: 202605181325-cleanup-dependabot-branches
- 日期: 2026-05-18

## 执行结果（按 PR 号顺序）

| # | PR | 路径 | 处置 | 结果 |
| --- | --- | --- | --- | --- |
| 1 | #1  | D | gh pr close + CI 失败评论 | Closed pull request quboliu/code-scalpel#1 |
| 2 | #2  | D | 同上 | Closed pull request quboliu/code-scalpel#2 |
| 3 | #4  | D | 同上 | Closed pull request quboliu/code-scalpel#4 |
| 4 | #5  | D | 同上 | Closed pull request quboliu/code-scalpel#5 |
| 5 | #7  | D | 同上（首次超时，重试成功） | Closed pull request quboliu/code-scalpel#7 |
| 6 | #9  | C | gh pr close + CONFLICTING 评论（首次超时，重试成功） | Closed pull request quboliu/code-scalpel#9 |
| 7 | #14 | D | 同 D（首次超时，重试成功） | Closed pull request quboliu/code-scalpel#14 |
| 8 | #15 | D | 同 D | Closed pull request quboliu/code-scalpel#15 |
| 9 | #17 | D | 同 D | Closed pull request quboliu/code-scalpel#17 |
| 10 | #18 | D | 同 D | Closed pull request quboliu/code-scalpel#18 |
| 11 | #19 | D | 同 D | Closed pull request quboliu/code-scalpel#19 |
| 12 | #20 | C | gh pr close + CONFLICTING 评论 | Closed pull request quboliu/code-scalpel#20 |
| 13 | #21 | C | 同 C | Closed pull request quboliu/code-scalpel#21 |
| 14 | #22 | D | 同 D | Closed pull request quboliu/code-scalpel#22 |
| 15 | #23 | D | 同 D | Closed pull request quboliu/code-scalpel#23 |
| 16 | #24 | C | 同 C（首次超时，重试成功） | Closed pull request quboliu/code-scalpel#24 |

总计：4 个 C 路径（CONFLICTING）+ 12 个 D 路径（CI 失败）= 16 个 PR 全部关闭。

## 远端分支删除

仓库启用了 GitHub 的 **auto-delete-branch-on-PR-close** 设定。`gh pr close` 后 GitHub 自动删除了对应 dependabot 分支：

- 手动 `git push origin --delete <branch>` 验证步骤前 8 个分支均返回 `remote ref does not exist`（说明已被 GitHub 自动删了）
- 第 9 个起遇到 ssh.github.com 临时网络超时 → 改用 `git fetch --prune` 让本地 ref 同步删除
- 最终 `git fetch --prune` 一次性 `[deleted]` 全部 16 个 `origin/dependabot/*` ref（fetch 输出确认）

## 终态验证

```bash
$ git branch -r | grep dependabot | wc -l
0

$ gh pr list --state open --limit 50 --json number,headRefName \
  --jq '.[] | select(.headRefName | startswith("dependabot/"))'
(空)
```

两条验收标准全部达成。

## 主分支状态

- `origin/main` HEAD 仍 = `6d9ad32`（未触发 merge，无变化）
- 本地 main 与 origin/main 同步
- 本地无新增分支、无 worktree 变化

## 已知异常

- gh CLI 在批量调用 GitHub GraphQL 时偶发 `dial tcp 198.18.0.94:443: i/o timeout`（PR #9, #14, #24, #7）→ 逐个重试一次即成功，未影响最终结果
- ssh.github.com 临时不可达 → 用 `git fetch --prune` 走 git+ssh（默认端口 22）成功
