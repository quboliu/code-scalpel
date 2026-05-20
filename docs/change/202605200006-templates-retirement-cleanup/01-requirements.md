# 01 需求分析 — templates 下线收尾清理

## 文档信息

- Task ID: 202605200006-templates-retirement-cleanup
- 任务级别: P 级（含 DB 表改名）
- 日期: 2026-05-20
- 前置任务: 202605191058、202605192257、202605192312

## 需求背景

templates 系统物理下线（任务 202605192312）后，05-delivery 列了 3 项收尾遗留。
本任务一次性清理干净。

## 目标

- **Todo1**：前端 `GenerationRun` / `ArtifactRunSummary` 类型收口 —— 前端类型仍是
  `template_*`，后端已返回 `diagram_set_*`，存在类型与运行时不一致
- **Todo2**：`template_categories` 表 + `models.TemplateCategory` 改名为
  `diagram_set_categories` / `DiagramSetCategory`，消除历史命名债
- **Todo3**：`studio/runs`、`studio/artifacts` 子路由迁出 `/studio/` 路径段

## 非目标

- 不动 observability 的 `template_name` 字段（前后端一致，仅命名旧，改它属公共
  API 契约变更且无功能收益）
- 不动 `bootstrap/templates/` embed 目录名（仍是图集/文档种子源）

## 影响范围

- 前端：`web/app/src/lib/api.ts`、`studio/*`、`tasks/generation/page.tsx`、`agent/*`
- 后端：`internal/models/{template_category,diagram_set}.go`、`cmd/server/main.go`、
  新增 RENAME 迁移
- DB：`ALTER TABLE template_categories RENAME TO diagram_set_categories`（0 行）

## 约束条件

- `diagram_sets.category_id` 外键依赖该表，改名后外键须保持有效
- Todo3 迁移后 agent/paper 流程的产物详情链接不得失效
- 落盘文档使用新加坡中文

## 风险点

- 表改名顺序：RENAME 须在 AutoMigrate 之前，否则 AutoMigrate 按旧模型重建空表
- 前端类型改名漏改消费方 → 构建失败（Next 严格模式兜底）
- Todo3 路由文件移动后 import 路径错位

## 验收标准

| ID | 验收项 |
| --- | --- |
| AC1 | 前端 `GenerationRun`/`ArtifactRunSummary` 无 `template_*` 字段，对齐后端 |
| AC2 | `diagram_set_categories` 表存在、`template_categories` 不存在、外键完好 |
| AC3 | `studio/runs`、`studio/artifacts` 迁到新路径，`/studio/` 目录清空删除 |
| AC4 | `go build ./...` + `docker build server/frontend` 通过 |
| AC5 | 图集/paper 卡/产物详情链路不回退 |
| AC6 | 5 份交付文档 + P 级附加内容齐全 |
