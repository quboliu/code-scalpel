# 现状分析

## 当前实现位置

- Graph HTTP handler 在 `pkg/api/graph/handler.go`，所有项目图接口挂在 `/projects/:id/graph...`，路由组统一使用 auth middleware。
- Graph service 在 `pkg/api/graph/service.go`，已有 `GetLayoutCommunities` 查询 `LayoutCommunity` 聚合数据。
- 布局预计算在 `pkg/graph/neo4j/layout.go` 的 `LayoutPrecomputer`，提供 `ComputeProjectLayout` 和增量版本。
- Worker 在 `pkg/worker/worker.go` 分析成功后异步触发布局预计算。
- Router 在 `pkg/api/router.go` 构建 `graph.NewService(...)` 后注册 graph handler。

## 关键路径

1. API 请求进入 `graph.Handler.RegisterRoutes` 注册的项目图路由。
2. Handler 从 auth context 读取 `user_id`，解析 `project_id`。
3. Service 查询项目与 owner，决定是否允许操作。
4. Service 查询最新成功 `jobs` 记录，计算 `analysis_version`。
5. Service 启动后台 goroutine 调用 `LayoutPrecomputer.ComputeProjectLayout`。
6. 客户端通过既有 `/projects/:id/graph` 或 `/projects/:id/graph/layout/communities` 查看 `layout_version`。

## 版本键现状

`pkg/worker/worker.go` 的 `jobAnalysisVersion` 返回：

```go
job.CompletedAt.UTC().Format(time.RFC3339Nano)
```

`pkg/api/graph/service.go` 的 `buildProjectVersion` 已用同样口径从最新成功 job 的 `completed_at` 生成 graph version。布局重建应复用这个方法，避免出现 API 与 worker 版本键分叉。

## 鉴权现状

既有 `loadAccessibleProject` 允许 owner 或 public project 读取。新端点要求 owner 鉴权，因此不能直接复用读权限判断，需要新增 owner-only 检查或在重建路径补充 owner 判断。

## 并发现状

`LayoutPrecomputer` 内部使用 PostgreSQL advisory lock 串行化同项目布局计算。当前 `acquireProjectLock` 会等待锁释放，适合 worker 背景任务；管理端点还需要在 API service 层返回 `already_running`，避免重复点击造成多个 goroutine 堆积。

## 已知约束

- `LayoutPrecomputer` 依赖 Neo4j client；API server 已持有 `r.neo4jClient`，router 装配时可构建 precomputer。
- 单测不应连接真实 Neo4j 或 Postgres，需要通过 interface 注入 fake precomputer，并用内存 SQLite 建最小表。
