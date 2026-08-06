# 01 需求分析

- **task-id**：202607051742-otel-tracing-skeleton
- **级别**：A（横切基建，新增依赖 + 四处热路径埋点 + 两个入口 init；默认关闭零行为变化）
- **来源**：架构评审债务 **D10**（无 tracing）、一步到位项 **A6**。

## 背景

全库零分布式追踪（go.mod 无 otel 依赖）。四个天然收口点——HTTP 中间件、队列 Dequeue、Neo4j 写入门、LLM ChatComplete——现在各是单点，埋 4 处 span 即打通「一次请求/一个分析任务」的跨组件因果链。评审判语：现在 4 处改动，分布式化后再补 = 考古。骨架先行，接后端留给运维选型。

## 目标

1. 新包 `pkg/observability/tracing`：OTel TracerProvider 装配（OTLP gRPC exporter + resource 带 service.name），**未配置 endpoint 即 no-op tracer**（零开销、零行为变化）；`Shutdown` 优雅刷；
2. slog 桥接：日志自动带当前 span 的 `trace_id`/`span_id`（无 span 则不加），使日志与 trace 可关联；
3. 四收口点埋 span：
   - HTTP：`middleware.Tracing()` server span（method + route + status），置于中间件链靠前；
   - 队列：`queue.Dequeue` 内 span（拿到 job 时带 job_id/type/language 属性）；
   - 写入门：`WriteIRIncremental` span（project_id + 节点/边计数属性）；
   - LLM：`agentLLMAdapter.ChatComplete`/`ChatCompleteStream` span（provider + model + token 属性）；
4. 两入口（server/worker）init tracing + defer Shutdown；配置经标准 OTel env（`OTEL_EXPORTER_OTLP_ENDPOINT` 等）+ 一个 `CS_TRACING_ENABLED` 总开关（默认 false）。

## 非目标

- 不接生产 trace 后端（Tempo/Jaeger），仅提供 collector 参考（docs）；
- 不做 metrics/log 的 OTel 化（Prometheus 保留）；
- 不追求全覆盖埋点，只打通四主干收口点（其余按需后续加）。

## 验收标准

1. 默认（未开启）：`go build ./...` + 全量测试绿；server/worker 启动与现状完全一致（no-op tracer，无 endpoint 连接尝试）；
2. 开启（`CS_TRACING_ENABLED=true` + 本地 OTLP collector）：一次 API 请求在 collector 里可见 span，且该请求日志的 `trace_id` 与 span 一致；一个分析任务可见 Dequeue→Write 的 span 链；
3. 关闭时热路径 span 调用开销可忽略（no-op span）。

## 约束与风险

- 新增 otel 依赖若干（sdk + otlp exporter + otelgin 或手写中间件）——体积可接受，是行业标准；
- 埋点 context 传播：四点必须用**入参 ctx 派生** span，不能新建 background ctx（否则断链）——codex 实施后 Claude review context 传播正确性；
- 默认关闭是硬约束：任何未配置场景绝不引入连接超时/阻塞。
