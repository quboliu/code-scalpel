# 05 交付总结

- **task-id**：202607051742-otel-tracing-skeleton
- **状态**：部分闭环。实现已完成，相关包验证通过；全仓 build 受当前沙箱 module cache 只读限制阻塞。

## 变更说明

新增 `pkg/observability/tracing`，提供 `Config`、`Init`、`Tracer`、`SpanIDs`、`NewSlogHandler`。默认关闭或 endpoint 为空时安装 no-op tracer provider，返回空 shutdown，不构造 OTLP exporter。

Server/Worker config 新增 `TracingEnabled`、`OTLPEndpoint`、`OTLPInsecure`。`cmd/server` 与 `cmd/worker` 使用 tracing slog handler 包装默认 JSON logger，并在配置加载后初始化 tracing。

四个收口点已埋 span：

- HTTP：新增 `middleware.Tracing()`，插入 Logger 后、Metrics 前；
- Queue：`Dequeue` 产 `queue.dequeue` span；
- Neo4j：incremental 写图产 `graph.write_incremental` span，并覆盖 scoped 直接调用；
- LLM：`ChatComplete` 与 `ChatCompleteStream` 产 `llm.chat_complete` span，stream 生命周期覆盖到 goroutine 转发结束。

补充 `deployments/observability/otel-collector.example.yaml` 与 `docs/engineering/tracing.md`，说明本地 collector/Jaeger 和环境变量开启方式。

## 验证结果

已通过：

- `GOCACHE=/tmp/codex-gocache go vet ./pkg/observability/... ./pkg/api/... ./pkg/queue/... ./pkg/graph/neo4j/...`
- `GOCACHE=/tmp/codex-gocache go test ./pkg/observability/... ./internal/config/... ./pkg/api/middleware/... -count=1`
- `GOCACHE=/tmp/codex-gocache go build ./pkg/observability/... ./pkg/api/... ./pkg/queue/... ./pkg/graph/neo4j/...`
- `git diff --check`

未通过：

- `GOCACHE=/tmp/codex-gocache go build ./...`

阻塞点：`golang.org/x/oauth2 v0.36.0` 源码 zip 未在本机 module cache，Go 尝试写全局 module cache lock，但该目录在当前沙箱只读。已用本机 sumdb 缓存补齐 go.sum h1，未联网下载。

## 闭环结论

代码实施完成，默认关闭零副作用、context 传播、slog 桥接和 stream span 生命周期均按设计落地。当前未能完全闭环全仓 build，需在可写 module cache 或已有 `oauth2 v0.36.0` 源码缓存的环境中重跑 `GOCACHE=/tmp/codex-gocache go build ./...`。


## 部署终态（2026-07-05 实测）

- 默认（不设 tracing env）主栈重建部署 server：`/health` 200、登录 200；`docker logs` grep `trace_id|otlp|tracing|dial 4317` 零命中——no-op 生效，行为与现状一致，零副作用得证。
- 遗留：OTLPInsecure 默认 true（仅开启 tracing 时生效），生产开启前须关注（sonnet 二审记录）。
