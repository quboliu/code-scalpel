# 02-现状分析

## 当前实现位置
- 任务文档统一位于 `tasks/<task-id>/`。
- 规则与流程说明集中在 `AGENTS.md`、`CLAUDE.md`，其中大量引用 `tasks/...`。
- 外部流程文档（`docs/agents/*.md`）也引用 `tasks`。

## 关键代码路径
- 修改点主要在文档与注释，实际路径引用入口包括：
  - `CLAUDE.md`、`AGENTS.md`
  - `GIT-WORKFLOW.md`
  - `docs/agents/*.md`
  - `benchmarks/layer4_capacity/README.md`
  - 任务目录内 `*.md`
  - `internal/models/*.go`、`pkg/api/space/dto.go`、`web/app/src/**/*.{ts,tsx}`、`deployments/*.yml`

## 数据流/调用链
1. 仓库路径重命名：`tasks` -> `tasks`。
2. 文档/配置中凡是出现历史路径字面引用时同步替换。
3. 回归脚本按约定命令进行路径残留检查。

## 已知问题
- 现有路径分布混杂在大量历史任务文件中，手工逐个修改易漏。
- 当前仓库存在大量历史任务目录，手工变更会非常耗时。

## 与需求相关模块、接口、配置
- 非运行时模块；仅流程文档、注释、脚本配置路径。
- 影响的配置文件主要为部署与工作流文档中的命名约定示例。

## 可能受影响上下游
- 新任务引用模板与文档巡检脚本。
- 任何外链手工脚本（若长期依赖旧路径，会需同步更新）。
