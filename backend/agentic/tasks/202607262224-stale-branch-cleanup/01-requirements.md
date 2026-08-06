# 01 需求分析 — 无用分支清理（S 级）

- task-id：`202607262224-stale-branch-cleanup`
- 日期：2026-07-26
- 范围：`code-scalpel` Git 分支与附属 worktree

## 背景与目标

后端仓库保留了 `feat/studio-nodes`、`feat/graph-explorer-support` 与 `feat/graph-explorer-api` 三个功能分支，以及一个目录名为 `feat/graph-explorer-api`、实际检出 `feat/graph-explorer-support` 的附属 worktree。用户要求分析并清理已落后且无用的分支。

目标是仅删除已完整并入 `main`、没有独有提交、实时远端 tip 与本地记录一致，且没有对应远端 PR head ref 的分支；移除附属 worktree 前必须确认没有未提交、未跟踪或需保留的忽略文件。

## 非目标

- 不修改业务代码、配置、数据或部署。
- 不删除 `main`，不改写任何 Git 历史。
- 不使用强制删分支、强制移除 worktree 或 force push。

## 用户故事

作为仓库维护者，我希望移除已经完全合入主干的遗留分支与空 worktree，以便分支列表与工作目录保持清晰，同时不损失任何未合入成果。

## 风险与控制

| 风险 | 控制 |
| --- | --- |
| 删除仍有独有提交的分支 | 以 `git rev-list --left-right --count main...<branch>` 验证右侧计数为 `0`，本地删除只用 `git branch -d` |
| worktree 含未保存资料 | 检查 porcelain status、`git clean -ndx`、submodule 与 `.codex/` 内容；确认 `.codex/` 为空后才移除 |
| 误删远端活跃分支 | 通过实时 `git ls-remote` 核对 tip，并检查候选 SHA 没有匹配的 `refs/pull/*/head` |

## 验收标准

1. 本地与实时远端只保留 `main`。
2. 后端只保留主 worktree。
3. `main` 工作区干净，且与 `origin/main` 同步。
4. pre-push `make gate` 通过。
