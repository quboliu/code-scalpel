# 方案设计

## 候选方案

### 方案 A：复用 graph service，注入 layout precomputer

- 在 `pkg/api/graph` 新增 `LayoutRebuildStatus` DTO。
- 在 `Service` 上新增 `WithLayoutPrecomputer` 和 `RebuildProjectLayout`。
- Service 内维护 `layoutRebuildRunning map[uuid.UUID]struct{}`，同进程同项目并发直接返回 `already_running`。
- 后台 goroutine 调用注入的 precomputer，完成后清理 running 标记并失效项目缓存。
- Router 用已有 Neo4j client 和 `r.db.DB()` 创建 `neo4j.NewLayoutPrecomputer` 后注入 graph service。

优点：改动小，符合 graph API 既有分层，单测简单。缺点：跨 API 进程的 `already_running` 仍由底层 advisory lock 串行保护，HTTP 响应无法精确感知其他进程已经持锁。

### 方案 B：新增专用 layout rebuild queue

- 新表记录 rebuild job 状态，API 入队，worker 消费。

优点：状态可观测。缺点：超出需求，引入迁移和新 worker 流程，不适合 P3 验收补洞。

## 最终方案

采用方案 A。理由：需求明确要求直接触发布局预计算且完成状态由既有 `layout_version` 查询接口体现，不需要新增状态模型。`LayoutPrecomputer` 保持最终串行保证，API service 层提供同进程幂等响应。

## 实施切片

1. DTO 与接口：新增 `LayoutRebuildResponse`、`LayoutRebuildStatus`、service 内 layout precomputer interface。
2. Service：新增 owner-only 项目校验、版本键获取、running map、异步触发与日志。
3. Handler/Route：新增 `POST /projects/:id/graph/layout/rebuild`。
4. Router 装配：server 有 Neo4j client 时构建并注入 `LayoutPrecomputer`。
5. 单测：覆盖 owner 鉴权、already_running、版本键。
6. 验证：执行全量 build/test 并写 `/tmp/m7-rebuild-report.md`。

## 接口与数据结构

HTTP response：

```json
{ "status": "started" }
```

或：

```json
{ "status": "already_running" }
```

Go interface：

```go
type layoutPrecomputer interface {
    ComputeProjectLayout(ctx context.Context, projectID uuid.UUID, analysisVersion string) error
}
```

## 兼容性

- 不改既有 layout 查询响应。
- 不改 worker 布局触发。
- 不新增数据库迁移。

## 回滚

- 移除新增 route、handler、service 注入和测试即可回到旧行为。
- 由于无 schema 变更和无持久化副作用，回滚无需数据处理。

## 验证方案

- `go test ./pkg/api/graph` 快速验证新增单测。
- `GOCACHE=/tmp/m7-rebuild-gocache go build ./...`。
- `GOCACHE=/tmp/m7-rebuild-gocache go test ./...`。
- 将实际结果写入 `/tmp/m7-rebuild-report.md`，失败时记录失败命令与原因。
