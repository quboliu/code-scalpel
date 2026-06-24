# 方案设计

## 候选方案对比

### 方案 A：只删除目录，不处理 git worktree 元数据

- 做法：直接删除 `.claude/worktrees` 目录。
- 优点：速度快。
- 缺点：会留下损坏的 git worktree 元数据和本地分支，后续 `git worktree list` 仍可能异常。
- 结论：不采用。

### 方案 B：使用 git worktree 正规移除，并删除已合入分支

- 做法：
  - 对每个 `.claude/worktrees/agent-*` 先确认无未提交改动、分支已合入 `main`。
  - 使用 `git worktree remove --force --force <path>` 移除 locked stale worktree。
  - 使用 `git branch -d <branch>` 删除对应本地分支。
  - 使用 `git worktree prune` 清理残留元数据。
- 优点：git 元数据一致，风险可控。
- 缺点：需要确认 locked worktree 的锁已经失效。
- 结论：采用。

### 方案 C：保留目录，仅更新 AGENTS.md

- 做法：不清理现有目录，只增加规则。
- 优点：零删除风险。
- 缺点：不满足用户“全部清理掉”的要求。
- 结论：不采用。

## 最终方案

采用方案 B，并同步更新 `AGENTS.md`：

1. 在清理前确认三类证据：
   - worktree 无未提交/暂存改动；
   - 分支已包含在 `main`；
   - locked pid 不存在。
2. 使用 git 正规命令移除 `.claude/worktrees/agent-*`。
3. 删除对应 `worktree-agent-*` 本地分支。
4. 清理空的 `.claude/worktrees` 目录。
5. 在 `AGENTS.md` 的“分支策略”下新增“Worktree 目录约束”：
   - 禁止在仓库内部创建 worktree。
   - 仅允许在当前仓库上级目录的分类目录下创建，例如：
     - `../feat/<branch-slug>`
     - `../fix/<branch-slug>`
     - `../exp/<branch-slug>`
     - `../chore/<branch-slug>`、`../docs/<branch-slug>`、`../refactor/<branch-slug>`、`../test/<branch-slug>` 如适用。
   - 创建前必须先确认目标目录不在当前仓库内部。

## 变更点清单

- 删除本地 `.claude/worktrees/agent-*` worktree。
- 删除本地 `worktree-agent-*` 分支。
- 修改 `AGENTS.md`。
- 新增任务文档和命令记录。

## 接口、数据结构、配置变更

- 无后端接口变更。
- 无数据库变更。
- 无生产配置变更。
- `AGENTS.md` 属于代理工作约束文档，影响后续开发流程。

## 兼容性影响

- 后续 agent 不能再把 worktree 建在仓库内部，例如 `.claude/worktrees/`。
- 已存在且符合约束的 `../feat/overview-enhancement` 不受影响。

## 回滚方案

- `AGENTS.md` 可通过 git revert 回滚。
- 已删除的 stale worktree 不建议恢复；如确需恢复，可基于已合入 `main` 的提交重新创建分支或 worktree。

## 验证方案

- `git worktree list --porcelain`：确认 `.claude/worktrees/agent-*` 不存在。
- `git branch --list 'worktree-agent-*'`：确认本地 agent 分支已删除。
- `test ! -e .claude/worktrees`：确认目录已移除。
- `git status --short --branch`：确认工作区只包含本任务文档与 `AGENTS.md` 变更，以及无关 `.antigravitycli/`。
- 提交并推送后确认 `main...origin/main` 同步。
