# 02 现状分析

- **task-id**：202607051742-otel-tracing-skeleton

## 收口点定位（全部单点，埋点便宜）

| 收口点 | 位置 | 现状 |
| --- | --- | --- |
| HTTP | `pkg/api/middleware/metrics.go` `Metrics()`；链在 `router.go:100-102`（Logger→Metrics→CORS） | 已有 in-flight/duration metric；span 可新增 `Tracing()` 中间件或并入 |
| 队列 Dequeue | `pkg/queue/postgres_queue.go:49` `Dequeue(ctx, language)`；唯一调用点 `worker.go:344` | 事务内 SKIP LOCKED；ctx 已贯穿 |
| 写入门 | `pkg/graph/neo4j/writer.go:95` `WriteIRIncremental(ctx, projectID, result, report)` | worker 分析主链路写图收口；ctx 贯穿 |
| LLM | `pkg/api/agent_llm_adapter.go:57` `ChatComplete(ctx, req)` + `:241` `ChatCompleteStream` | agent 循环唯一 ChatComplete 实现；ctx 贯穿 |

四点入参均有 `ctx context.Context`——span 可正确从上游派生，无断链风险。

## slog 现状

- `cmd/server/main.go:44` 与 worker 类似：`slog.SetDefault(slog.New(slog.NewJSONHandler(os.Stdout, ...)))`——全局 default logger，无 context 感知；
- 桥接方案：包一层 `slog.Handler`，`Handle` 时从 record 的 ctx 取 `trace.SpanContextFromContext` 注入 `trace_id`/`span_id` attr（slog 的 `Handler.Handle(ctx, record)` 天然带 ctx）。

## 依赖现状

- go.mod 无任何 otel；需新增 `go.opentelemetry.io/otel`、`otel/sdk`、`otel/exporters/otlp/otlptrace/otlptracegrpc`、`otel/trace`；HTTP 可选 `otelgin`（或手写中间件避免额外依赖——倾向手写，四点风格统一）；
- 主栈无 collector 容器（本任务不加进默认 compose，仅 docs 给参考）。

## 配置现状

- `internal/config/config.go` ServerConfig/WorkerConfig 走 env tag；新增 `CS_TRACING_ENABLED`（默认 false）+ 复用 OTel 标准 env（exporter endpoint 等由 otel sdk 直接读，不必进 config struct）。
