# 04 部署与验证

- **task-id**：202607051742-otel-tracing-skeleton

## 构建与单元（组长在真实环境复跑）

| 项 | 结果 |
| --- | --- |
| `go build ./...`（含 otel 依赖下载补齐） | 通过（codex 沙箱只读 cache 卡在 x/oauth2，真实环境已补） |
| `go vet ./...` 全仓 | 干净 |
| `go test ./pkg/observability/... ./internal/config/... ./pkg/api/middleware/... ./pkg/queue/...` | 全绿 |
| tracing 包单测（no-op Init / SpanIDs 空 / slog 有无 span 两分支 / shutdown 二次安全） | 绿 |

## 组长 review（四埋点 + no-op）

- no-op 默认关闭：exporter/resource/provider 全在 `!Enabled||Endpoint==""` 的 return 之后，物理不可达；
- 四埋点 context 传播：HTTP `c.Request.Context()` 派生 + `WithContext` 回写；queue/writer/LLM 均入参 ctx 派生；
- stream LLM span：顶部无 defer End，错误路径显式 End，goroutine 内 defer End 覆盖流结束——正确。

## 独立二审（sonnet，两条硬约束逐项）

- **默认关闭零副作用 PASS**：grep 证实 otlptracegrpc.New/NewTracerProvider/SetTracerProvider 仅 provider.go 一处，无 init()、无旁路构造、shutdown 二次调用安全；
- **context 传播不断链 PASS**：四埋点逐一核实派生源与新 ctx 下传；额外证实 Logger 中间件（注册在 Tracing 前）因洋葱模型在 c.Next() 后取 ctx 能拿到 trace_id，配套把 slog.X 换成 *Context 变体；
- span 生命周期无泄漏/无双重 End；slog 无 span 不注入空 trace_id；otel 依赖锁 v1.44.0 无漂移；
- 非阻塞观察：OTLPInsecure 默认 true 仅在显式开启 tracing 时生效，生产开启前关注（记入遗留）。
- **结论：可合入，无需修复。**

## 部署与症状级验证

- 默认（不设 tracing env）主栈部署：/health 200、日志无 trace_id、无 collector 连接错误——见 05 终态回填。
