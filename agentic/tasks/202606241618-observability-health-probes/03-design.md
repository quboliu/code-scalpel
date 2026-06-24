# 方案设计

## 候选方案

### 方案 A：保持 concrete client 字段

- 优点：零改动。
- 缺点：Interface 继续过宽，测试必须依赖具体 client 或不测。
- 结论：不采用。

### 方案 B：在 graph 或 storage 包新增 health adapter

- 优点：可以复用到别的调用方。
- 缺点：当前只有 observability 需要这个 seam；新增外部 package 会制造假想 seam。
- 结论：不采用。

### 方案 C：在 observability package 定义最小 probe interface

- 优点：Interface 贴近使用者；concrete adapter 无需修改；测试可以直接 fake；router 仍是 composition root。
- 缺点：如果未来多个 package 需要统一 health probe，需要再提升到共享 package。
- 结论：采用。

## 最终方案

在 `pkg/api/observability/service.go` 内定义两个小 Interface：

```go
type GraphHealthProbe interface {
    Ping(context.Context) error
}

type ObjectStorageHealthProbe interface {
    BucketExists(context.Context) (bool, error)
}
```

然后：

- `Service.neo4jClient` 改名为 `graphProbe`，类型为 `GraphHealthProbe`。
- `Service.s3Client` 改名为 `objectStoreProbe`，类型为 `ObjectStorageHealthProbe`。
- `NewService` 参数类型改为这两个 interface。Router 继续传原来的 `*neo4j.Client` 与 `*s3.Client`。
- `checkNeo4j` 和 `checkMinIO` 使用 probe 字段，不改变返回状态。
- 新增 `service_health_test.go`，用 fake probe 覆盖状态矩阵。

## 实施切片

1. 文档切片：落需求、现状、设计和命令记录。
2. Interface 切片：替换 observability Service 内 concrete client 字段和构造参数。
3. 测试切片：新增 fake probe 单元测试。
4. 验证切片：运行 observability、API、agent 回归和 server build。
5. Git 切片：提交并推送。

## 接口和数据结构变更

- Go 构造函数签名从 concrete client 改为 interface：
  - `NewService(db, cfg, graphProbe, objectStoreProbe)`
- HTTP 响应 DTO 不变。
- 数据库结构不变。
- Router 调用语义不变，现有 concrete client 自动满足 interface。

## 兼容性

- 对外 HTTP 行为不变。
- `neo4j` 与 `minio` ServiceStatus 的 key/name/status/detail/port 语义保持不变。
- 未注入 client 时仍返回 `unknown`。

## 回滚方案

如回归失败，可把 `Service` 字段和 `NewService` 参数恢复为 `*neo4j.Client` / `*s3.Client`，并删除 fake probe 测试。无数据迁移，回滚仅涉及代码。

## 验证方案

- `rg` 检查 `pkg/api/observability/service.go` 不再 import Neo4j/S3 concrete package。
- `go test -count=1 ./pkg/api/observability`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
