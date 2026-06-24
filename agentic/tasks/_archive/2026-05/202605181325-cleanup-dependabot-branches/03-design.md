# 03 方案设计 — dependabot 批量清理决策树

## 文档信息

- Task ID: 202605181325-cleanup-dependabot-branches
- 日期: 2026-05-18

## 决策树

对每个 dependabot 远端分支，按以下顺序判断：

```
查 PR state
├─ MERGED / CLOSED   → A. 仅删远端分支（GitHub 可能已自动删，命令幂等）
└─ OPEN
    ├─ mergeable=MERGEABLE && CI 全 SUCCESS  → B. gh pr merge --merge --delete-branch
    ├─ mergeable=CONFLICTING                  → C. gh pr close + 评论 + push --delete
    ├─ CI 有 FAILURE                          → D. gh pr close + 评论 CI 失败 + push --delete
    └─ 无 PR                                  → E. push --delete
```

## 本次处置矩阵（基于 02 现状）

| 路径 | 数量 | 处理动作 |
| --- | --- | --- |
| A | 0 | — |
| B（merge） | 0 | — |
| C（CONFLICTING） | 4 | gh pr close + 评论 + push --delete |
| D（CI 失败） | 12 | gh pr close + 评论 + push --delete |
| E（孤儿分支） | 0 | — |

CONFLICTING 4 个：#9 gin, #20 minio-go, #21 pgx, #24 eslint
其余 12 个 OPEN PR 走 D 路径（CI 失败为主）。

## 关闭评论文案

**C 路径（CONFLICTING）**：
> 已经过时，与最新 main 冲突。如果该依赖升级仍有必要，请等 dependabot 重新生成 PR。

**D 路径（CI 失败）**：
> 当前 CI 多项失败（Go Lint / Security / Test / Frontend Check 等），且该升级对应的代码差异已无价值。关闭以清理 dependabot 队列，dependabot 后续会基于最新 main 重新生成 PR。

## 兼容性影响

- `origin/main` 不会被本次清理改动（没有 merge 操作）
- 本地 main 不需要 pull（无 merge）
- 历史 PR 关闭记录在 GitHub UI 仍可追溯

## 回滚方案

- close PR 可在 GitHub UI 用 "Reopen pull request" 撤销
- 删除的 dependabot 分支：dependabot 在下一次轮询时会自动重生（如果依赖版本仍是最新 candidate）
- 因此本任务**实质不可逆操作有限**

## 验证方案

1. 每条命令的退出码 / gh 返回的 URL / SHA 必须记录
2. 终态用 `git fetch --prune && git branch -r | grep dependabot | wc -l` 必须 = 0
3. `gh pr list --state open --json headRefName --jq '.[] | select(.headRefName | startswith("dependabot/"))'` 必须为空

## 批处理顺序

按 PR 编号从小到大顺序处理（#1, #2, #4, #5, #7, #9, #14, #15, #17, #18, #19, #20, #21, #22, #23, #24），避免漏处理。

每个分支处置后：
- C/D 路径：`gh pr close <num> --comment "..."`，然后 `git push origin --delete <branch>`
- 失败容忍：`git push origin --delete` 即使分支已被 GitHub 自动删（403/404）也 OK
