# 需求分析

## 背景

前序重构已经把 `pkg/api/graph` 中多个查询能力收口到 Graph readmodel seam，并由 API router 在 composition root 显式注入 `readmodel.NewNeo4j` adapter。当前继续推进同一条架构收口路线，需要确认后台 worker 的分析后置 insights 预热路径也使用同一 adapter 注入方式。

## 目标

- 补齐 `cmd/worker` 中 Graph insights prebuilder 的 readmodel adapter 注入。
- 保持 API router 与 worker 两个 composition root 的 Graph module 装配方式一致。
- 让 worker 分析成功后的 `PrebuildProjectInsights` 能访问 `InsightReader`，避免因为缺少 readmodel 导致后台预热失败。

## 非目标

- 不修改 Graph module 的对外构造函数签名。
- 不删除 `Service.neo4jClient` 字段或大面积清理 Neo4j 依赖。
- 不重构 worker 任务调度、layout precompute 或 artifact pipeline。
- 不处理 Dependabot 安全告警。

## 用户故事

作为开发期维护者，我希望 Graph readmodel seam 在 API 与 worker 场景中都被正确装配，这样分析完成后的 insights 快照可以被后台预热，而不是等用户请求时才暴露配置缺口。

## 输入输出

- 输入：现有 worker 启动路径、Graph readmodel adapter、worker insights prebuild 配置。
- 输出：worker 启动时构造 Graph readmodel adapter，并注入到 Graph insights prebuilder。

## 影响范围

- `cmd/worker/main.go`
- 本任务文档目录：`agentic/tasks/202606241210-worker-graph-readmodel-wiring/`

## 约束

- 变更必须最小化，不能扩大到未设计的 Graph constructor 清理。
- composition root 显式装配 adapter，避免把生产 adapter 隐藏进 Graph module 构造函数。
- 继续遵守当前仓库任务文档、验证与提交规范。

## 风险

- 风险较低。新增 adapter 与 API router 使用同一实现，主要风险是 import 或构造调用遗漏导致 worker build 失败。
- 如果 `neo4j` client 初始化失败，worker 原有流程已经提前返回，本次不改变该错误模式。

## 验收

- `cmd/worker/main.go` 中 `graphapi.NewService(...).WithReadModel(readmodel.NewNeo4j(...))` 装配完成。
- `go build ./cmd/worker` 通过。
- Graph/worker 相关测试通过或明确记录失败原因。
