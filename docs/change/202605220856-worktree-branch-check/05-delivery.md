# 05 交付总结与闭环：Worktree 分支盘点

## 文档信息

- Task ID: 202605220856-worktree-branch-check
- 需求标题: 查看当前所有 worktree branch
- 日期: 2026-05-22
- 负责人: Codex

## 1. 任务目标

盘点当前仓库注册的 Git worktree，确认每个 worktree 对应的分支、HEAD、锁定状态、工作区是否干净，以及相对 `origin/main` 的领先/落后情况。

## 2. 结论

当前共有 5 个 Git 注册 worktree：

| Worktree | Branch | HEAD | 状态摘要 |
| --- | --- | --- | --- |
| `/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel` | `main` | `8f6c6e2` | 与 `origin/main` 持平；主工作区有未跟踪本地目录和查询文档 |
| `/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/.claude/worktrees/agent-ada25866cd1958aa6` | `worktree-agent-ada25866cd1958aa6` | `0a1f737` | 干净；被 Claude agent 锁定；相对 `origin/main` 落后 49、领先 1 |
| `/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/.claude/worktrees/agent-aef96f72a320ef12f` | `worktree-agent-aef96f72a320ef12f` | `2046371` | 干净；被 Claude agent 锁定；相对 `origin/main` 落后 49、领先 1 |
| `/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/.claude/worktrees/agent-aff3cef65056f2b6c` | `worktree-agent-aff3cef65056f2b6c` | `c35298e` | 干净；被 Claude agent 锁定；相对 `origin/main` 落后 49、领先 1 |
| `/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/overview-enhancement` | `feat/overview-enhancement` | `895c8f0` | 干净；跟踪 `origin/feat/overview-enhancement`；相对 `origin/main` 落后 3、领先 6 |

## 3. 关键发现

- 主 worktree 当前分支为 `main`，HEAD 与 `origin/main` 一致。
- 主 worktree 存在未跟踪项：`.antigravitycli/`、`.claude/worktrees/`、`docs/change/202605220855-latest-task-check/`，以及本次查询文档目录。
- 3 个 `.claude/worktrees/agent-*` worktree 都处于 `locked` 状态，锁定说明为 `claude agent ... (pid 7749)`。
- 3 个 agent worktree 均为独立 `worktree-agent-*` 分支，各自只有 1 个领先 `origin/main` 的提交，同时落后 `origin/main` 49 个提交，说明它们基于较旧主线创建。
- `feat/overview-enhancement` 是外部 feature worktree，工作区干净，分支与远端同名分支同步，但相对 `origin/main` 存在 6 个独有提交和 3 个主线未包含提交。

## 4. 闭环结论

本次为只读盘点任务，未修改业务代码或配置。已完成 worktree branch 概览与风险提示。
