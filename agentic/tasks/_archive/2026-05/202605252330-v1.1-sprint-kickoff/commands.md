# commands.md：v1.1 sprint kickoff 命令记录

> task-id：202605252330-v1.1-sprint-kickoff

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git worktree remove ../feat/v1.1-fix.*` × 5 + `../feat/v1.1-p0.*` × 6 | 清理 11 个旧 worktree | ✅ 全清 |
| 2 | `git branch -D feat/v1.1-fix.* feat/v1.1-p0.*` × 11 | 删 11 个已合并分支 | ✅ 全删，main 唯一 |
| 3 | `mkdir agentic/tasks/202605252330-v1.1-sprint-kickoff` | 创建 kickoff task 目录 | ✅ |
| 4 | Write 01-requirements / 02-current-state / 03-design / 04-verification / 05-delivery / commands | 落盘 6 份 kickoff 文档 | ✅ |
| 5 | `git add agentic/tasks/202605252330-v1.1-sprint-kickoff/` + commit | 主仓 kickoff 阶段 commit | ⏳ |
| 6 | 用户对 W1 派单方案拍板 | 启动条件 | ⏳ |
| 7 | 建 P0.1 + P0.2 sub-task 文档 + 创建 worktree + 派 codex | W1 启动 | ⏳ |

---

## 跨工具协作纪录

| 工具 | 任务 | 输出位置 |
|---|---|---|
| Claude Code | kickoff 文档起草 + worktree 编排 | 主对话 + agentic/tasks/202605252330-v1.1-sprint-kickoff/ |
| Codex (gpt-5.3-codex-spark) | W1 启动后承接代码任务 | ⏳ |
| Agy (antigravity-cli) | 每 gate 前 review | ⏳ |

---

## 备注

- W1 启动后所有命令记录到各 sub-task 的 commands.md
- 本 task 主要是对齐文档，不实施代码
