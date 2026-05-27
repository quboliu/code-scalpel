# 03-设计：v1.2 W13 — Worker.executeJob 集成

> task-id：202605262206-v1.2-W13-worker-integration

## 现状（Explore 摸排）

```go
// pkg/analyzer/router.go (29 lines, 已 ship)
type EngineFlags struct { JavaEngine, RustEngine bool }
func Resolve(registry *Registry, projectLang string, flags EngineFlags) Analyzer { ... }

// internal/config/config.go:179-180 (已 ship)
JavaEngine bool `env:"CS_JAVA_ENGINE" envDefault:"false"`
RustEngine bool `env:"CS_RUST_ENGINE" envDefault:"false"`

// cmd/worker/main.go:74-81 现状
az, err := analyzer.Get(lang)  // 全局 DefaultRegistry，未注册 javajdt/rustanalyzer

// pkg/worker/worker.go:615-620 现状
result, analyzeErr = w.analyzer.Analyze(ctx, tempDir)  // 直接调，没走 router
```

## 方案

### 改动 1：cmd/worker/main.go

- import `pkg/analyzer/javajdt` + `pkg/analyzer/rustanalyzer`
- 在 main() init 处显式 `analyzer.DefaultRegistry.Register("java-jdt", javajdt.New(...))` + `Register("rust-analyzer", rustanalyzer.New(...))`
- 把 cfg.Worker.JavaEngine / RustEngine 构造 `analyzer.EngineFlags{...}` 传入 Worker

### 改动 2：pkg/worker/worker.go

- Worker struct 加字段 `engineFlags analyzer.EngineFlags` + `registry *analyzer.Registry`
- Worker.New() 接受这两个参数
- `executeJob` 中 line 612-620 改：
  ```go
  // 检测语言 → Resolve
  lang := detectLanguage(tempDir, w.analyzer.Language())
  resolved := analyzer.Resolve(w.registry, lang, w.engineFlags)
  if resolved != nil {
      // 用 resolved（可能是 javajdt / rustanalyzer / fallback）
  }
  ```

需要确认：`w.analyzer.Language()` 是否已存在；或者从 job 元数据拿 lang。

### 改动 3：pkg/worker/router_test.go

mock registry + analyzer，4 个 case：
- `lang=java, JavaEngine=true` → 返 java-jdt analyzer
- `lang=java, JavaEngine=false` → 返 treesitter java
- `lang=rust, RustEngine=true` → 返 rust-analyzer
- `lang=rust, RustEngine=false` → 返 treesitter rust

## 兼容性

- env var 默认 false：行为不变
- env var on：用 LSP analyzer；如 LSP analyzer 不可用（如 jdt.ls binary 不在）→ analyzer.New() 应不报错（lazy init），但 Analyze() 调用时报错，由 worker 现有 error 路径处理
