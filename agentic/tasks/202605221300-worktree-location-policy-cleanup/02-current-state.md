# 现状分析

## 当前功能实现位置

- worktree 元数据由 git 管理，可通过 `git worktree list --porcelain` 查看。
- 实际目录位于：
  - `.claude/worktrees/agent-ada25866cd1958aa6`
  - `.claude/worktrees/agent-aef96f72a320ef12f`
  - `.claude/worktrees/agent-aff3cef65056f2b6c`
- 约束规则写在仓库根目录 `AGENTS.md` 的“分支策略”章节。

## 当前 worktree 状态

当前仓库 worktree：

| 路径 | 分支 | 状态 |
| --- | --- | --- |
| 当前仓库根目录 | `main` | 正常 |
| `.claude/worktrees/agent-ada25866cd1958aa6` | `worktree-agent-ada25866cd1958aa6` | locked，pid 7749 不存在 |
| `.claude/worktrees/agent-aef96f72a320ef12f` | `worktree-agent-aef96f72a320ef12f` | locked，pid 7749 不存在 |
| `.claude/worktrees/agent-aff3cef65056f2b6c` | `worktree-agent-aff3cef65056f2b6c` | locked，pid 7749 不存在 |
| `../feat/overview-enhancement` | `feat/overview-enhancement` | 符合新目录约束，保留 |

## 关键证据

- `.claude/worktrees` 总大小约 `7.8G`。
- 三个 agent worktree 均无未提交/暂存改动。
- 三个 `worktree-agent-*` 分支均已被 `main` 包含。
- `git rev-list --left-right --count main...<branch>` 对三个分支均显示 `70 0`，表示 `main` 相对这些分支有后续提交，而这些分支没有领先 `main` 的提交。
- `ps -fp 7749` 无进程输出，说明锁对应的 agent 进程已经不存在。

## 已知问题

- `.claude/worktrees` 位于仓库内部，会造成：
  - `git status` 长期显示未跟踪目录；
  - 仓库目录体积膨胀；
  - agent 临时工作目录和主仓库内容混杂；
  - 后续清理和审计成本增加。
- `AGENTS.md` 目前只规定分支命名，没有规定 worktree 目录位置。

## 可能受影响上下游

- 后续使用 Claude/Codex/其他 agent 创建 worktree 的流程。
- 本地磁盘空间。
- git worktree 管理和本地分支清理流程。
