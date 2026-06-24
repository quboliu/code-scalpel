# 01 需求分析 — 批量清理 dependabot 远端分支

## 文档信息

- Task ID: 202605181325-cleanup-dependabot-branches
- 任务级别: A 级（涉及 CI/CD 与依赖管理，多分支批量操作）
- 日期: 2026-05-18

## 需求背景

四个 feat 分支刚 merge 进 main 并清理本地分支。`origin/main` 当前位于 `6d9ad32`。
远端仍有 16 个 dependabot 分支堆积，影响远端整洁度与后续依赖升级 PR 的可读性。

## 目标

- 逐个判定 16 个 dependabot 远端分支的处置策略：**merge 还是 close**
- 处置完成后，所有 16 个对应远端分支必须从 `origin/dependabot/*` 中清除
- 不引入回归（不强 merge、不 force push）

## 非目标

- 不评估每个依赖升级的具体业务影响
- 不本地复跑 docker compose / npm install / go build 验证 merge 后效果（依赖 PR 的 CI status checks 判断）
- 不修复 dependabot PR 自身的 CI 失败问题（由后续 dependabot 重生成 PR 时再处理）

## 输入

16 个 dependabot 远端分支清单 + 它们对应 PR 的 `state / mergeable / statusCheckRollup`。

## 输出

- 16 条远端分支处置记录（merge / close + delete）
- 5 份交付文档 + commands.md
- 1 个 commit + push

## 影响范围

- 远端仓库 `quboliu/code-scalpel` 的 dependabot 分支
- 可能影响 `origin/main`（如果有 PR 走 merge 路径）
- 本地 main 工作区（`git pull` 同步）

## 约束条件

- 不 force push
- 任何 merge 必须 fast-forward 或 conflict-free
- 凭证（GitHub token 等）不得落盘
- 不碰 main 以外的本地分支与 worktree

## 风险点

- merge 失败/CI 红了 main → 立刻 revert
- branch protection 拦截 merge → 改 close
- 某分支无对应 PR → 直接 `push --delete`

## 验收标准

1. `git fetch --prune` 后 `git branch -r | grep dependabot | wc -l == 0`
2. 每个分支都有明确的处置记录（merged sha / closed 评论 ID / 删除 confirmation）
3. 主 worktree main 分支保持 clean
4. 提交一个独立的 commit 描述本次清理工作
