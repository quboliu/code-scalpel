# 02-现状：v1.2 W13 — Worker.executeJob 集成

> task-id：202605262206-v1.2-W13-worker-integration

## 已就位（Explore subagent 摸排）

- ✅ `pkg/analyzer/router.go` Resolve() + EngineFlags（v1.2 W2 时就 ship）
- ✅ `internal/config/config.go:179-180` env var `CS_JAVA_ENGINE` / `CS_RUST_ENGINE`
- ✅ `pkg/analyzer/javajdt/` 12 NT + 21 ET
- ✅ `pkg/analyzer/rustanalyzer/` 11 NT + 14 ET

## 缺口

- ❌ `cmd/worker/main.go` 没 register javajdt + rustanalyzer
- ❌ `pkg/worker/worker.go` 没用 Resolve()，直接 `w.analyzer.Analyze()`
- ❌ 没有 router 集成单测
- ❌ Worker.New() 没接受 EngineFlags / Registry 参数

## 接口约定确认

- `analyzer.Analyzer` 接口已包含 `Language()` 方法
- `javajdt.New(cfg)` 已 ship
- `rustanalyzer.New(cfg)` 已 ship
- 全部不依赖 docker 启动（cfg 可空）
