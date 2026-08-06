# 02 现状分析 — dependabot 远端分支快照

## 文档信息

- Task ID: 202605181325-cleanup-dependabot-branches
- 日期: 2026-05-18

## 远端状态快照（执行前）

- `origin/main` HEAD: `6d9ad32`（Merge branch 'feat/capacity-discovery-design' into main）
- 本地 main: 与 `origin/main` 同步
- 本地仅 main 一个分支，仅 main 一个 worktree

## 16 个待处理 dependabot 远端分支与对应 PR

通过 `gh pr list --state all --limit 100` 拿到的快照：

| # | PR | Branch | State | Mergeable | 关键 CI |
| --- | --- | --- | --- | --- | --- |
| 1 | 17 | dependabot/docker/deployments/docker/golang-1.26.2-bookworm | OPEN | UNKNOWN | Go Lint/Security/Test/Frontend Check **FAILURE** |
| 2 | 5 | dependabot/github_actions/actions/checkout-6 | OPEN | UNKNOWN | 全部主干 CI **FAILURE** |
| 3 | 7 | dependabot/github_actions/actions/setup-go-6 | OPEN | UNKNOWN | 全部主干 CI **FAILURE** |
| 4 | 4 | dependabot/github_actions/docker/login-action-4 | OPEN | UNKNOWN | 全部主干 CI **FAILURE** |
| 5 | 2 | dependabot/github_actions/docker/setup-buildx-action-4 | OPEN | UNKNOWN | 全部主干 CI **FAILURE** |
| 6 | 1 | dependabot/github_actions/golangci/golangci-lint-action-9 | OPEN | UNKNOWN | 全部主干 CI **FAILURE** |
| 7 | 9 | dependabot/go_modules/github.com/gin-gonic/gin-1.12.0 | OPEN | CONFLICTING | 全部主干 CI **FAILURE** |
| 8 | 21 | dependabot/go_modules/github.com/jackc/pgx/v5-5.9.1 | OPEN | CONFLICTING | Go Lint/Security/Test/Frontend Check **FAILURE** |
| 9 | 20 | dependabot/go_modules/github.com/minio/minio-go/v7-7.0.100 | OPEN | CONFLICTING | 同上 |
| 10 | 19 | dependabot/go_modules/github.com/tree-sitter/tree-sitter-rust-0.24.2 | OPEN | MERGEABLE | Go Lint/Security/Test/Frontend Check **FAILURE** |
| 11 | 18 | dependabot/go_modules/golang.org/x/tools-0.44.0 | OPEN | MERGEABLE | 同上 |
| 12 | 15 | dependabot/npm_and_yarn/web/app/autoprefixer-10.4.27 | OPEN | MERGEABLE | 全部主干 CI **FAILURE** |
| 13 | 24 | dependabot/npm_and_yarn/web/app/eslint-10.2.0 | OPEN | CONFLICTING | Go Lint/Security/Test/Frontend Check **FAILURE** |
| 14 | 23 | dependabot/npm_and_yarn/web/app/jsdom-29.0.2 | OPEN | MERGEABLE | Go Lint/Security/Test/Frontend Check **FAILURE** |
| 15 | 14 | dependabot/npm_and_yarn/web/app/multi-c6586c7467 | OPEN | MERGEABLE | 全部主干 CI **FAILURE** |
| 16 | 22 | dependabot/npm_and_yarn/web/app/types/node-25.6.0 | OPEN | MERGEABLE | Go Lint/Security/Test/Frontend Check **FAILURE** |

## 关键发现

**所有 16 个 OPEN PR 至少有一个核心 CI 检查 FAILURE**（Go Lint / Go Security / Go Test / Frontend Check 至少有一项失败；老 PR 还伴随 Go Build / Agent Eval / Frontend Security 失败）。

按决策树定义：
- 没有任何 PR 满足「OPEN + MERGEABLE + statusCheckRollup 全 SUCCESS」 → **没有走 B 路径（merge）的候选**
- 6 个 CONFLICTING → 走 C 路径（close + 评论 + 删分支）
- 10 个 MERGEABLE 但 CI 红 → 走 D 路径（close + 评论 CI 失败 + 删分支）
- 没有「无 PR 仅有分支」的情况 → 不走 E 路径

## 历史 CLOSED PR（已经无对应远端分支，无需处理）

PR #3, #6, #8, #10, #11, #12, #13, #16 — 状态 CLOSED，且 `git branch -r` 已不存在对应分支。
