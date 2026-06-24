# 01-需求：v1.2 W13 — Worker.executeJob 集成 + feature flag 灰度

> task-id：202605262206-v1.2-W13-worker-integration
> 等级：A

## 背景

`pkg/analyzer/router.go` Resolve() 函数 + EngineFlags{JavaEngine,RustEngine} 在 v1.2 早期已写好。
`internal/config/config.go` env var `CS_JAVA_ENGINE` / `CS_RUST_ENGINE` 也已定义（默认 false = treesitter 现状）。

但：
- `cmd/worker/main.go` 没有注册 `javajdt.New()` / `rustanalyzer.New()` 到 DefaultRegistry
- `pkg/worker/worker.go:612-620` 直接调 `w.analyzer.Analyze()`，没走 router.Resolve()

W13 完成接入，让 worker 启动时可用 `CS_JAVA_ENGINE=true` / `CS_RUST_ENGINE=true` 灰度切换。

## 目标

- `cmd/worker/main.go`：注册 javajdt + rustanalyzer 到 DefaultRegistry（按 init()-style 或 displayed New())
- `pkg/worker/worker.go`：调用点改走 `analyzer.Resolve(registry, lang, flags)`
- 加单测：`worker_router_test.go`（mock registry，feature flag on/off 各跑一遍 → 验证 router 选择正确）
- 默认行为不变：env var 未设 → treesitter（v1.1 等价）

## 非目标

- 修 LSP client notification routing（W14）
- e2e benchmark（W15）

## 影响范围

- 修改：`cmd/worker/main.go`（注册 + 传 EngineFlags 进 Worker）
- 修改：`pkg/worker/worker.go`（调用 Resolve）+ Worker struct 加 engineFlags 字段
- 修改：`internal/config/config.go`（无变更，但 review env var 命名一致性）
- 新增：`pkg/worker/router_test.go`

## 约束

- 不能 break v1.1 行为：env var 默认 false → 走 treesitter
- 不能 regress worker 已有单测
- 不污染 skills/、不动 javajdt/rustanalyzer/

## 验收

- `go build ./cmd/worker/... ./pkg/worker/...` PASS
- `go vet` PASS
- `go test ./pkg/worker/...` PASS
- 新单测覆盖 router 选择 4 个 case（Java engine on/off、Rust engine on/off）
