# 现状分析

## 当前实现位置

- `pkg/api/observability/service.go`
  - import `pkg/graph/neo4j`，字段为 `neo4jClient *neo4jClient.Client`。
  - import `pkg/storage/s3`，字段为 `s3Client *s3Client.Client`。
  - `checkNeo4j` 只调用 `s.neo4jClient.Ping(ctx)`。
  - `checkMinIO` 只调用 `s.s3Client.BucketExists(ctx)`。
- `pkg/api/router.go`
  - 在 composition root 中创建 `observability.NewService(r.db, r.cfg.Observability, r.neo4jClient, r.s3Client)`。
  - 同时负责 graph readmodel、upload、files 等 concrete adapter 组装。

## 关键路径

1. `/api/v1/observability/overview` 或 `/summary` 进入 handler。
2. Handler 调用 `Service.GetOverview` 或 `Service.GetSummary`。
3. Service 调用 `collectServiceStatuses`。
4. `collectServiceStatuses` 顺序检查 API、Postgres、Neo4j、MinIO、Prometheus、Generation Worker。
5. Neo4j 与 MinIO 状态只依赖两个健康检查方法，不消费任何 graph query 或 object 操作。

## 已知问题

- Observability Module 的 Interface 太宽：为了一个 `Ping` 认识完整 Neo4j client；为了一个 `BucketExists` 认识完整 S3 client。
- 该 Module 没有单元测试覆盖 health 状态降级语义。
- Router 作为组装根持有 concrete adapter 是合理的，但这种依赖不应该继续流入 observability Service 内部。

## 上下游影响

- 上游 HTTP handler 不需要变化。
- Router 调用点可以保持传 concrete client；Go 的结构类型会自动满足小 interface。
- Neo4j/S3 client 不需要实现额外 adapter。
- 测试可通过 fake probe 直接覆盖 service status 分支，不需要真实 Neo4j 或 MinIO。

## 结论

这是一个典型浅 Interface 问题：observability 需要的是 health probe 能力，而不是外部 adapter 的完整实现。将 seam 放在 observability package 内部能提升 locality：健康状态判断、降级文案和测试集中在一个 Module；composition root 仍负责组装具体 adapter。
