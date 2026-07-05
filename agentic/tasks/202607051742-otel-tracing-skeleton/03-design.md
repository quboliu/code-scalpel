# 03 方案设计

- **task-id**：202607051742-otel-tracing-skeleton
- **分工**：骨架 API 与「默认关闭 / context 传播」硬约束 Claude 定稿，实施派 codex，Claude review context 传播与 no-op 正确性，sonnet subagent 二审「未配置时零副作用」。

## 包 API 定稿（`pkg/observability/tracing`）

```go
// Config 由调用方从环境/config 组装。Enabled=false 时 Init 返回 no-op，
// 绝不建立任何网络连接（未配置场景零副作用是硬约束）。
type Config struct {
    Enabled     bool   // CS_TRACING_ENABLED
    ServiceName string // "code-scalpel-api" / "code-scalpel-worker"
    Endpoint    string // OTEL_EXPORTER_OTLP_ENDPOINT（Enabled 时必需，空则降级 no-op + Warn）
    Insecure    bool   // 本地 collector 免 TLS
}

// Init 装配全局 TracerProvider。返回 shutdown（幂等，defer 调用）。
// Enabled=false 或 Endpoint 空：设置 no-op provider，shutdown 为空操作，err=nil。
func Init(ctx context.Context, cfg Config) (shutdown func(context.Context) error, err error)

// Tracer 返回命名 tracer（未 Init 时是 no-op，安全调用）。
func Tracer(name string) trace.Tracer

// SpanFromContextID 辅助：取当前 trace_id/span_id（供 slog 桥接），无 span 返回空串。
func SpanIDs(ctx context.Context) (traceID, spanID string)
```

- Init：`resource.New`（service.name + service.version）+ `otlptracegrpc.New`（endpoint/insecure）+ `sdktrace.NewTracerProvider`（batcher）+ `otel.SetTracerProvider` + `otel.SetTextMapPropagator(TraceContext+Baggage)`；no-op 分支直接 `otel.SetTracerProvider(noop.NewTracerProvider())` 并返回空 shutdown；
- **默认关闭铁律**：Enabled=false 时**完全不 import 触发**任何 grpc 拨号；exporter 只在 Enabled 分支构造。

## slog 桥接（`tracing.NewSlogHandler(inner slog.Handler)`）

```go
// 包装底层 handler，Handle 时从 ctx 注入 trace_id/span_id（有 span 才加）。
func NewSlogHandler(inner slog.Handler) slog.Handler
```
两入口 `slog.SetDefault(slog.New(tracing.NewSlogHandler(slog.NewJSONHandler(os.Stdout, opts))))`。

## 四收口点埋 span（context 派生，绝不新建 background）

1. **HTTP**（新 `pkg/api/middleware/tracing.go` `Tracing()`）：`ctx, span := tracer.Start(c.Request.Context(), "http "+route)`；`c.Request = c.Request.WithContext(ctx)`；`c.Next()`；span 设 `http.method`/`http.route`/`http.status_code`；置于 `router.go` 链中 Logger 之后、Metrics 之前（**span 必须最外层之一，让 trace_id 能进后续所有日志**）；
2. **Dequeue**（`postgres_queue.go`）：`ctx, span := tracer.Start(ctx, "queue.dequeue")`；拿到 job 后设 `job.id`/`job.type`/`job.language` 属性；无 job（ErrNoJob）也正常 End；
3. **写入门**（`writer.go WriteIRIncremental`）：`ctx, span := tracer.Start(ctx, "graph.write_incremental")`；设 `project.id`，End 前设结果 `nodes.written`/`edges.written`（从 stats）；
4. **LLM**（`agent_llm_adapter.go` 两方法）：`ctx, span := tracer.Start(ctx, "llm.chat_complete")`；设 `llm.provider`/`llm.model`（req 里有）；成功后设 token 属性（result.Usage）；stream 版在 goroutine 里 End，注意 span 生命周期覆盖流结束。

所有 span 用 `defer span.End()`（或 stream 手动 End），错误时 `span.RecordError(err)` + `span.SetStatus(codes.Error, ...)`。

## 配置装配

- `internal/config`：ServerConfig/WorkerConfig 加 `TracingEnabled bool env:"CS_TRACING_ENABLED" envDefault:"false"` + `OTLPEndpoint string env:"OTEL_EXPORTER_OTLP_ENDPOINT"` + `OTLPInsecure bool env:"OTEL_EXPORTER_OTLP_INSECURE" envDefault:"true"`；
- server/worker main 组装 `tracing.Config` 调 `Init`，`defer shutdown(ctx)`。

## 参考 collector（docs，不进默认 compose）

`deployments/observability/otel-collector.example.yaml` + `docs/engineering/tracing.md`（华文：如何起本地 collector + Jaeger all-in-one 观测，如何设两个 env 开启）。

## 候选对比

| 决策 | 选定 | 弃选理由 |
| --- | --- | --- |
| HTTP 埋点 | 手写 Tracing 中间件 | otelgin 是好选择但多一个依赖；四点手写风格统一、可控 span 名 |
| 默认状态 | 关闭（no-op provider） | 默认开启会让所有未配置部署尝试连 collector 超时——违背零副作用 |
| exporter | OTLP gRPC | 行业默认；Jaeger/Tempo/collector 通吃 |
| 采样 | 默认 parentbased_always_on（骨架期） | 生产采样率留给运维 env（OTEL_TRACES_SAMPLER），骨架不预设 |

## 兼容性与回滚

- 默认关闭 = 行为与现状逐字节一致；回滚 revert 单 commit；新依赖不影响未开启路径。

## 验证方案

1. 默认：`go build ./...` + `go vet` + 全量测试绿；`docker compose up server`（不设 tracing env）→ /health 正常、日志无 trace_id、无 collector 连接错误；
2. 开启：起本地 `otel/opentelemetry-collector` + `jaegertracing/all-in-one`（临时 `--rm` 容器），server 设 `CS_TRACING_ENABLED=true OTEL_EXPORTER_OTLP_ENDPOINT=localhost:4317`，打一次 API 请求 → Jaeger UI 见 span + 日志 trace_id 匹配；测完清理临时容器；
3. sonnet subagent 二审：确认 Enabled=false 路径无任何 exporter 构造/grpc 拨号；context 四点均从入参派生。
