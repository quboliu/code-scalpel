# commands.md — 202607162219-sitewide-uiux-premium（后端切片）

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `pwd`；限定两仓 `rg --files`；两仓 `git status --short --branch` 与 `git remote -v` | 接手提交任务，确认核心仓库、改动与 remote | 成功；后端 `main` 与 `origin/main` 同步，2 个文件已暂存 |
| 2 | 读取后端 `AGENTS.md`、前端 `CLAUDE.md` 与既有 `commands.md` | 核对仓库专属提交、质量门与命令记录纪律 | 成功 |
| 3 | 两仓 `git status --porcelain=v2`、diff/stat/check、最近 5 笔 log；读取跨仓任务文档 | 核对 staged 状态、变更边界、task-id 与提交意图 | 成功；后端 7 行新增、1 行修改，归属本任务 |
| 4 | `apply_patch` 更新前端交付状态与命令记录 | 补记接手提交阶段证据 | 成功 |
| 5 | `mkdir -p agentic/tasks/202607162219-sitewide-uiux-premium` | 创建后端同 task-id 强制任务目录 | 成功 |
| 6 | `apply_patch` 新增后端 01—05 与 `commands.md` | 补齐 P 级需求、现状、设计、验证、风险、回滚、灰度、监控与交付记录 | 成功 |
| 7 | `make gate` | 后端提交前唯一质量门 | 成功；总覆盖率 47.2%（门槛 45%），所有检查通过；golangci-lint 有一条 generated-file filter 路径 warning，但为 `0 issues` |
| 8 | `git fetch origin`、`git rev-list --left-right --count HEAD...origin/main`、`git status`、`git diff --check` | 避免非快进、混入未知远端改动或空白错误 | 成功；分叉 `0 0`，diff check 干净 |
| 9 | `git add -A`、`git diff --cached --check`、status/stat/name-status | 暂存并审计完整提交边界 | 成功；8 个文件，124 行新增、1 行删除；无空白错误 |
| 10 | `git commit -m "fix(observability): 根治监控限流与图谱查询瓶颈" ...` | 提交本任务后端切片 | 待执行 |
| 11 | `git push origin main` | 推送后端 `main` | 待执行；最终结果见本轮交付回复 |
