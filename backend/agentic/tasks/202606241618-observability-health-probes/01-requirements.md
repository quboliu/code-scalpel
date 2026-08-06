# 需求分析

## 背景

上一轮已经把 API graph 对 Neo4j vocabulary 的直接依赖拆出。继续扫描后，`pkg/api/graph` 已无真实 Neo4j import；剩余真实 adapter 依赖主要在 composition root 和 `pkg/api/observability`。Router 作为组装根依赖具体 adapter 合理，但 observability Service 只需要做健康检查，却直接持有 `*neo4j.Client` 与 `*s3.Client`，让这个业务 Module 知道了两个外部 adapter 的完整 interface。

## 目标

- 将 `pkg/api/observability.Service` 对 Neo4j 与 S3 的依赖收口为最小 health probe interface。
- 保持 `observability.NewService` 的调用语义兼容：router 仍可直接传入现有 concrete client。
- 保持 `/observability` 响应 schema、状态 key、状态文案、端口字段不变。
- 增加单元测试覆盖 health probe 的 up/down/unknown/degraded 行为。

## 非目标

- 不重构 observability 的 job、generation、agent、profile-card 统计查询。
- 不改 router 的 composition root 角色。
- 不改 Neo4j 或 S3 client 实现。
- 不处理 Dependabot 安全告警。

## 用户故事

作为维护 Code Scalpel 的工程师，我希望 observability Module 只知道“检查图数据库是否可达”和“检查对象存储 bucket 是否存在”这两个小 Interface，而不是知道 Neo4j client 与 S3 client 的完整实现细节。这样健康检查逻辑可以用 fake probe 单测覆盖，后续替换 adapter 时不需要改 observability 业务代码。

## 输入输出

- 输入：`context.Context` 和已注入的 health probe。
- 输出：`ServiceStatus` 列表中 `neo4j` 与 `minio` 的状态保持现有语义：
  - probe 未注入：`unknown`
  - probe 返回错误：`down`
  - S3 bucket 不存在：`degraded`
  - probe 成功：`up`

## 影响范围

- `pkg/api/observability/service.go`
- 新增或修改 `pkg/api/observability` 单元测试
- 任务文档 `agentic/tasks/202606241618-observability-health-probes/`

## 约束

- 修改前必须完成需求、现状、设计文档。
- 不能扩大到 dashboard 查询重构。
- 不能改变 HTTP handler 和 router 的外部行为。
- concrete Neo4j/S3 adapter 仍在 composition root 组装，不为了“彻底无 import”牺牲清晰度。

## 风险

- 若 interface 命名过泛，会变成新的工具函数垃圾桶。
- 若 fake 测试只测 happy path，无法证明原先降级语义保持。
- 若 NewService 签名改得过大，会波及 router 和测试构造。

## 验收标准

- `pkg/api/observability/service.go` 不再 import `pkg/graph/neo4j` 或 `pkg/storage/s3`。
- `checkNeo4j` 只依赖 `Ping(context.Context) error`。
- `checkMinIO` 只依赖 `BucketExists(context.Context) (bool, error)`。
- 单元测试覆盖 Neo4j disabled/down/up 与 MinIO disabled/down/degraded/up。
- `go test -count=1 ./pkg/api/observability ./pkg/api/... ./pkg/agent/...`、`go build ./cmd/server`、`git diff --check` 通过。
