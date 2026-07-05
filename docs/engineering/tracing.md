# OpenTelemetry Tracing

本页说明本地如何开启 tracing。默认配置是关闭：`CS_TRACING_ENABLED=false` 或 `OTEL_EXPORTER_OTLP_ENDPOINT` 为空时，API server 和 worker 都只安装 no-op tracer provider，不会创建 OTLP exporter，也不会拨号 collector。

## 本地 Collector + Jaeger

以下命令只作为临时本地观测用，不属于默认 compose 栈。本任务不要求运行 Docker；需要人工验证时才执行。

```bash
docker network create codescalpel-otel || true

docker run --rm --name jaeger --network codescalpel-otel \
  -p 16686:16686 \
  -p 4317 \
  jaegertracing/all-in-one:latest

docker run --rm --name otel-collector --network codescalpel-otel \
  -p 4317:4317 \
  -p 4318:4318 \
  -v "$PWD/deployments/observability/otel-collector.example.yaml:/etc/otelcol/config.yaml:ro" \
  otel/opentelemetry-collector:latest \
  --config=/etc/otelcol/config.yaml
```

Jaeger UI: `http://localhost:16686`。

## 开启 API Server

```bash
export CS_TRACING_ENABLED=true
export OTEL_EXPORTER_OTLP_ENDPOINT=localhost:4317
export OTEL_EXPORTER_OTLP_INSECURE=true
```

启动 API server 后，HTTP middleware 会创建 `http <route>` span。请求日志如果使用 `slog` 的 context-aware 方法（例如 `InfoContext`）会自动带 `trace_id` 和 `span_id`。

## 开启 Worker

worker 使用同一组环境变量：

```bash
export CS_TRACING_ENABLED=true
export OTEL_EXPORTER_OTLP_ENDPOINT=localhost:4317
export OTEL_EXPORTER_OTLP_INSECURE=true
```

分析 worker 会在 `queue.dequeue` 和 `graph.write_incremental` 两个收口点产 span；agent LLM adapter 会在 `llm.chat_complete` 产 span，并记录 provider、model 与 token 计数。stream 场景的 span 生命周期覆盖到流结束。

## 关闭与回滚

取消 `CS_TRACING_ENABLED` 或清空 `OTEL_EXPORTER_OTLP_ENDPOINT` 即回到 no-op。默认关闭路径不会连接 collector，适合所有未配置环境直接升级。
