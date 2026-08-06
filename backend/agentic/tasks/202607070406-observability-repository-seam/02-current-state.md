# 现状分析

## 当前实现位置

`pkg/api/observability/service.go` 中 `Service` 当前直接持有 `db *gorm.DB`，多个私有方法直接构造 GORM 查询：

- `collectProfileCardSummary` 通过 `profileCardBaseQuery` 分别按 status、trigger 聚合，并计算 stale 数量。
- `collectProfileCardJobs` 通过 `profileCardBaseQuery` 过滤、分页并预加载 `Project`。
- `collectAgentBrief` 直接构造三段 agent session 查询，分别统计总数、状态数与 token 总和。
- `collectAgentData` 查询全部可见 agent sessions。
- `collectToolCallStats` 聚合 `agent_steps` 工具调用。
- `collectWorkflowPatterns` 查询 session 工具序列，但当前不检查 `.Error`。
- `collectGenerationData` 查询 generation runs，并调用 `countArtifactsByRunIDs` 与 `countArtifacts`。
- `countProjects` 与 `collectJobData` 统计可见项目和作业。
- `checkPostgres` 直接调用 `s.db.DB()` 和 `PingContext`。

`pkg/api/observability/timeseries.go` 中 `Timeseries` 对 `agent_sessions`、`jobs`、`routine_runs`、`generation_runs` 各有一段内联查询，Go 侧继续负责按天分桶。

## 关键路径

- HTTP handler 调用 observability Service。
- Service 根据当前用户 `userID` 通过 `assets.ScopeFor(...).Visible(userID).Gorm()` 做项目可见性过滤。
- 查询结果转换为 dashboard DTO，排序、截断、成功率、stale 计算等仍由 Service 完成。

## 已知行为与必须保留的差异

- Profile-card summary stale 统计使用 `COALESCE(last_heartbeat_at, started_at, updated_at)`。
- Profile-card job stale 列表使用 `COALESCE(last_heartbeat_at, updated_at, started_at, created_at)`。
- workflow pattern 查询错误当前没有返回通道，迁移后仍应丢弃 repository error。
- agent brief 当前三段 GORM 链分开构造，不共享 query builder。
- `countArtifactsByRunIDs` 对空 `runIDs` 返回非 nil 空 map，且不查询数据库。

## 上下游影响

- 上游：`pkg/api/router.go` 需要改为传入 GORM repository。
- 下游：handler 与 DTO 不需要改动，API 响应结构保持不变。
- 测试：健康探针测试保留 `nil` repository；timeseries 测试需通过 GORM repository 注入测试数据库。
