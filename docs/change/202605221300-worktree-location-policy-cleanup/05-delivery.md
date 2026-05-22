# 交付总结与闭环

## 改了什么

- 清理 `.claude/worktrees` 下的三个 stale Claude agent worktree。
- 删除对应的三个本地 `worktree-agent-*` 分支。
- 在 `AGENTS.md` 中新增“Worktree 目录约束”，明确禁止在仓库内部创建 worktree。
- 新规则要求 worktree 只能创建在当前仓库上级目录的分类目录下，例如 `../feat/<branch-slug>`、`../fix/<branch-slug>`、`../exp/<branch-slug>`。

## 为什么这么改

`.claude/worktrees` 位于仓库内部，导致仓库目录膨胀、`git status` 长期出现未跟踪目录，也让临时 worktree 与主仓库混杂。将 worktree 固定到上级目录分类下，可以保持主仓库干净，并让长期分支、实验分支和修复分支更容易审计和清理。

## 改动文件

- `AGENTS.md`
- `docs/change/202605221300-worktree-location-policy-cleanup/01-requirements.md`
- `docs/change/202605221300-worktree-location-policy-cleanup/02-current-state.md`
- `docs/change/202605221300-worktree-location-policy-cleanup/03-design.md`
- `docs/change/202605221300-worktree-location-policy-cleanup/04-verification.md`
- `docs/change/202605221300-worktree-location-policy-cleanup/05-delivery.md`
- `docs/change/202605221300-worktree-location-policy-cleanup/commands.md`

## 配置、接口、数据变更

- 无后端接口变更。
- 无数据库变更。
- 无生产配置变更。
- 有代理工作流约束变更：后续禁止在仓库内部创建 git worktree。

## 回滚预案

- 如需回滚规则，可 revert 本任务提交。
- 已清理的 worktree 均已合入 `main`，通常不需要恢复；如确需恢复，可从对应提交或 `main` 重新创建上级目录 worktree。

## 验收闭环

| 验收项 | 结果 |
| --- | --- |
| `.claude/worktrees` 全部清理 | ✅ 已移除 |
| 对应本地分支清理 | ✅ 三个 `worktree-agent-*` 分支已删除 |
| 保留合规上级目录 worktree | ✅ `../feat/overview-enhancement` 保留 |
| `AGENTS.md` 新增约束 | ✅ 已新增 Worktree 目录约束 |
| 工作区不再显示 `.claude/worktrees/` | ✅ 已验证 |

## 遗留问题

- `.antigravitycli/` 仍是未跟踪本地工具目录，和本任务无关，未处理。

## 上线建议

可发布。该任务只涉及本地 worktree 清理和代理工作流约束文档，不影响运行时服务。
