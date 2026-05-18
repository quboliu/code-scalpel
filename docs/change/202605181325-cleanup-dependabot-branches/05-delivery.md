# 05 交付总结与闭环 — dependabot 批量清理

## 文档信息

- Task ID: 202605181325-cleanup-dependabot-branches
- 日期: 2026-05-18

## 变更说明

### 改了什么

- 关闭了 16 个 dependabot OPEN PR（4 个 CONFLICTING + 12 个 CI 失败）
- 远端 16 个 `dependabot/*` 分支被 GitHub auto-delete-on-close 全部清理
- 新增任务交付文档 6 份（01/02/03/04/05 + commands.md）

### 为什么这么改

- 这 16 个 PR 没有一个满足「OPEN + MERGEABLE + CI 全 SUCCESS」，全部需要 close 而非 merge
- 不消化的 dependabot 队列会阻塞后续依赖升级 PR 的可读性
- dependabot 会在下次轮询时基于最新 main 重新生成 PR（如该依赖版本仍是 candidate）

### 改动了哪些文件

仓库代码无任何改动。仅新增：

- `docs/change/202605181325-cleanup-dependabot-branches/01-requirements.md`
- `docs/change/202605181325-cleanup-dependabot-branches/02-current-state.md`
- `docs/change/202605181325-cleanup-dependabot-branches/03-design.md`
- `docs/change/202605181325-cleanup-dependabot-branches/04-verification.md`
- `docs/change/202605181325-cleanup-dependabot-branches/05-delivery.md`
- `docs/change/202605181325-cleanup-dependabot-branches/commands.md`

### 是否有配置/接口/数据变更

无。仅远端 GitHub PR 状态与分支拓扑变化。

### 回滚预案

- 单个 close 可在 GitHub UI Reopen
- 已删除分支：dependabot 下次轮询会自动重生
- 因此不可逆操作有限

### 已知限制

- 本任务不修复 dependabot PR 的 CI 失败本身。后续 dependabot 重生 PR 后，CI 失败可能依然存在 → 那是单独的「修主线 CI」任务

## 闭环验收

### 需求是否完成

是。

### 验收项逐条核对

| 验收项 | 结果 |
| --- | --- |
| `git branch -r \| grep dependabot \| wc -l == 0` | 达成（0） |
| 每个分支有明确处置记录 | 达成（见 04 表格） |
| 主 worktree main 保持 clean（无未跟踪以外） | 达成 |
| 单个独立 commit | 待提交（本文档完成后立即 commit） |

### 验证证据

- `gh pr list --state open --json headRefName --jq '.[] | select(.headRefName | startswith("dependabot/"))'` 返回空
- `git branch -r | grep dependabot` 返回空
- 16 条 `Closed pull request quboliu/code-scalpel#N` 输出（见 04）
- `git fetch --prune` 显示全部 16 个远端 ref `[deleted]`

### 遗留问题

dependabot 的 CI 失败是真实失败（主分支也有问题？需另排查）。属于「修主线 CI」独立任务，本次范围外。

### 上线建议 / 是否可发布

不涉及生产部署。任务完成即闭环。

### 后续待办

- 排查为何 dependabot PR 上 Go Lint / Go Security / Go Test / Frontend Check 全红 — 是否 main 本身 CI 也是红的？还是 dependabot fork 权限问题？
- 等 dependabot 下次轮询后回看哪些依赖升级 PR 会再生成
