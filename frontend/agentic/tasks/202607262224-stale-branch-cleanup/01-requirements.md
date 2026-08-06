# 01 需求分析 — 无用分支清理（S 级）

- task-id：`202607262224-stale-branch-cleanup`
- 日期：2026-07-26
- 范围：`code-scalpel` Git 分支

## 背景与目标

前端仓库保留了已经落后主干的 `feat/graph-explorer-fusion`。用户要求清理落后且无用的分支。

仅当该分支已完整并入 `main`、没有独有提交、实时远端 tip 与本地记录一致，且没有对应远端 PR head ref 时，才删除本地与 `origin` 同名引用。

## 非目标

- 不修改前端业务代码、配置或部署。
- 不删除 `main`，不改写 Git 历史。
- 不使用强制删分支或 force push。

## 用户故事

作为仓库维护者，我希望移除已经完整并入主干的遗留分支，以便分支列表保持清晰，同时不损失任何未合入成果。

## 风险与控制

使用 `git rev-list --left-right --count main...feat/graph-explorer-fusion` 证明分支独有提交数为 `0`；本地只用有合并保护的 `git branch -d`，远端删除前以实时 refs 与 PR head refs 复核。

## 验收标准

1. 本地与实时远端只保留 `main`。
2. `main` 工作区干净，且与 `origin/main` 同步。
3. pre-push `npm run gate` 通过。
