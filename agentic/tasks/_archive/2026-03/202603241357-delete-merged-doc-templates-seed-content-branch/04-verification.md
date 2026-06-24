# 04 部署与验证

## 文档信息

- Task ID: 202603241357-delete-merged-doc-templates-seed-content-branch
- 需求标题: 删除已合并的 `feat/doc-templates-seed-content` 本地与远端分支
- 日期: 2026-03-24
- 执行人: AI Agent
- 部署环境: 本地仓库 / Git 远端 `origin`

## 1. 构建 / 编译检查

不适用（本任务仅涉及 Git 分支清理，无代码构建）。

## 2. 验证项

| 验证项 | 验证方式 | 结果 | 备注 |
| --- | --- | --- | --- |
| 删除前本地目标分支存在 | `git branch --list feat/doc-templates-seed-content` | ✅ 通过 | 删除前可查询到该分支 |
| 删除前远端目标分支存在 | `git branch -r --list origin/feat/doc-templates-seed-content` | ✅ 通过 | 删除前可查询到远端 tracking 分支 |
| 目标分支已合并 | `git branch --merged` 与 `git branch -r --merged` | ✅ 通过 | 本地与远端 merged 列表均包含该分支 |
| 本地目标分支已删除 | `git branch --list feat/doc-templates-seed-content` | ✅ 通过 | 删除后查询结果为空 |
| 远端目标分支已删除 | `git push https://... --delete ...` 与 `git ls-remote --heads https://... feat/doc-templates-seed-content` | ✅ 通过 | HTTPS 删除成功，`ls-remote` 无输出 |
| linked worktree 未丢失未追踪文件 | `git -C ... status --short --branch` | ✅ 通过 | worktree 处于 detached 状态，未追踪文件仍在 |
| 其他分支未被改动 | `git worktree list --porcelain` 与当前分支检查 | ✅ 通过 | 主工作树仍在 `main`，仅目标分支与其 tracking ref 被清理 |

## 3. 验证结论

- 本地分支 `feat/doc-templates-seed-content` 已删除
- 远端分支 `feat/doc-templates-seed-content` 已删除
- 为释放本地分支引用，linked worktree `/home/quboliu/WorkSpace/code-scalpel-doc-templates` 已切换到 detached HEAD，且其中未追踪文件 `docs/sharded-brewing-wand.md` 保留不变
- 无代码构建、单元测试或集成测试需求
