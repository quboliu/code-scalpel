# 05-交付：v1.2 W13 — Worker.executeJob 集成

> task-id：202605262206-v1.2-W13-worker-integration

## 状态

✅ **已闭环**。

## 变更总览

### 修改

- `cmd/worker/main.go`：
  - 新增 javajdt / rustanalyzer import
  - `analyzer.Get(lang)` 前注册 `java-jdt` + `rust-analyzer` 到 DefaultRegistry
  - 构造 `analyzer.EngineFlags{JavaEngine: cfg.Worker.JavaEngine, RustEngine: cfg.Worker.RustEngine}` 传入 `worker.Config`
- `pkg/worker/worker.go`：
  - Worker struct 加 `engineFlags` / `registry` 字段
  - Worker.Config 增加 EngineFlags / Registry 字段（New() 未传则用 analyzer.DefaultRegistry，向后兼容）
  - 新增 `analyzerForJob()` helper：按 `w.language` + flags 调 `analyzer.Resolve()`
  - executeJob legacy 调用改用 resolved analyzer，保留 OptionsAnalyzer 路径 + 原 fallback

### 新增

- `pkg/worker/router_test.go`：4 个 case 覆盖
  - Java engine on → java-jdt
  - Java engine off → treesitter java
  - Rust engine on → rust-analyzer
  - Rust engine off → treesitter rust

## 闭环结论

- 三连 PASS：`go build/vet/test ./cmd/worker/... ./pkg/worker/...`
- 默认 env var false → 行为完全等价 v1.1（baseline analyzer）
- env var on → 走 LSP analyzer
- 不破坏 OptionsAnalyzer 接口

## 派单回顾

- codex (gpt-5.5 high, sandbox workspace-write) 独跑 worktree `feat/w13-worker-integration`：194,472 tokens / ~10 min（中途无 FAIL）
- 与 W14 codex 完全并行 disjoint：W13 改 `cmd/worker/main.go` + `pkg/worker/worker.go`，W14 改 `pkg/analyzer/lsp/` + `javajdt + rustanalyzer/analyzer.go`，无冲突
- Claude 主仓：合并 + commit
