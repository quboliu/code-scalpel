# 需求分析

## 需求背景

当前仓库内部存在 `.claude/worktrees/` 目录，下面有 Claude agent 自动创建的多个 git worktree。该目录位于当前仓库内部，体积较大，且不符合用户希望的 worktree 管理方式。

用户要求：

- 清理 `.claude/worktrees` 下的所有 worktree。
- 更新 `AGENTS.md` 约束：任何 worktree 分支目录仅允许创建在当前仓库目录的上级目录中，并按 `feat`、`fix`、`exp` 等分类目录组织。

## 目标

- 删除 `.claude/worktrees` 下的 stale worktree。
- 删除对应的 `worktree-agent-*` 本地分支，前提是确认它们已合入 `main` 且无未提交改动。
- 保留符合新规范的外部 worktree，例如当前上级目录中的 `feat/overview-enhancement`。
- 在 `AGENTS.md` 中增加明确、可执行的 worktree 目录约束。
- 完成验证、提交并推送。

## 非目标

- 不清理当前仓库上级目录中符合规范的 `feat/`、`fix/`、`exp/` worktree。
- 不修改当前主分支业务代码。
- 不处理 `.antigravitycli/` 等与本需求无关的本地工具目录。

## 输入输出

- 输入：当前 git worktree 列表、`.claude/worktrees` 目录、`AGENTS.md`。
- 输出：`.claude/worktrees` 清空/移除；`AGENTS.md` 新增 worktree 目录规则；本任务文档、提交和推送记录。

## 影响范围

- 本地 git worktree 元数据。
- 本地 `worktree-agent-*` 分支。
- 仓库根目录 `AGENTS.md`。
- 本任务文档目录 `docs/change/202605221300-worktree-location-policy-cleanup/`。

## 约束条件

- 清理前必须确认 worktree 无未提交改动。
- 清理前必须确认对应分支已被 `main` 包含。
- 禁止删除未合入或有未提交改动的 worktree。
- 目录约束应写入 `AGENTS.md`，后续 agent 必须遵守。

## 风险点

- 如果误删未合入 worktree，可能丢失工作成果。
- locked worktree 需要使用强制移除；必须先确认锁 pid 不存在。
- 删除本地分支不会影响远端，但如果还有未推送的独立提交会造成丢失；本次需通过 `git branch --contains` 和 `git rev-list` 验证规避。

## 验收标准

- `git worktree list --porcelain` 不再显示 `.claude/worktrees/agent-*`。
- `.claude/worktrees` 目录不存在或为空。
- `worktree-agent-*` 本地分支已删除。
- `AGENTS.md` 明确禁止在仓库内部创建 worktree，并规定只允许在上级目录的 `feat/`、`fix/`、`exp/` 等目录下创建。
- `git status --short --branch` 不再显示 `.claude/worktrees/`。
- 本任务提交并推送到远端。
