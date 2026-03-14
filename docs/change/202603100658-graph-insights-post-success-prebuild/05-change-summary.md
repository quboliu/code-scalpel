# 05 修改说明

## 文档信息

- Task ID: `202603100658-graph-insights-post-success-prebuild`
- 需求标题: 图谱洞察成功后预构建优化
- 日期: 2026-03-10
- 负责人: Codex

## 1. 改动概述

- 将 graph insights snapshot 的构建时机从“主要依赖用户访问 / server 轮询预热”前移到“worker 成功完成任务后异步触发”
- 为预构建增加开关、超时和并发上限
- 修正 snapshot 持久化上下文，避免大项目上算完结果却在落库阶段因为原超时上下文失效

## 2. 代码改动

### 2.1 Graph Service

- 文件:
  - `pkg/api/graph/service.go`

- 变更:
  - 新增 `PrebuildProjectInsights`
  - 抽出 `buildInsightsSnapshot`
  - 新增 `persistInsightSnapshot`
  - `saveInsightSnapshot` 继续复用现有表结构

### 2.2 Worker

- 文件:
  - `pkg/worker/worker.go`
  - `cmd/worker/main.go`

- 变更:
  - 新增 `InsightsPrebuilder` 接口
  - 在 job `MarkSuccess` 后异步触发预构建
  - 增加预构建并发信号量与超时控制

### 2.3 配置

- 文件:
  - `internal/config/config.go`

- 新增配置:
  - `GRAPH_INSIGHTS_BUILD_ON_SUCCESS_ENABLED`
  - `GRAPH_INSIGHTS_BUILD_ON_SUCCESS_TIMEOUT`
  - `GRAPH_INSIGHTS_BUILD_ON_SUCCESS_CONCURRENCY`

### 2.4 指标

- 文件:
  - `pkg/metrics/metrics.go`

- 新增指标:
  - `codescalpel_graph_insights_prebuild_total{language,result}`

## 3. 兼容性说明

- 无新增对外 API
- 无前端协议变更
- 无数据库 schema 变更
- 与现有 snapshot 表、内存缓存、server 预热完全兼容

## 4. 风险与处理

- 风险:
  - 大项目预构建耗时较长
  - 后台并发预构建可能增加图库读压

- 已处理:
  - worker 端增加并发上限
  - worker 端增加超时
  - snapshot 持久化改为独立短上下文

## 5. 涉及文件

- [config.go](/home/quboliu/WorkSpace/code-scalpel/internal/config/config.go)
- [service.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/graph/service.go)
- [metrics.go](/home/quboliu/WorkSpace/code-scalpel/pkg/metrics/metrics.go)
- [worker.go](/home/quboliu/WorkSpace/code-scalpel/pkg/worker/worker.go)
- [main.go](/home/quboliu/WorkSpace/code-scalpel/cmd/worker/main.go)

## 6. 结论

- 这次修改已经把 graph insights 的冷构建进一步从用户路径挪到后台成功链路
