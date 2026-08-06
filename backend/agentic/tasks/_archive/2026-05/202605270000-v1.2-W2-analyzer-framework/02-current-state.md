# 02-现状分析：W2 启动前现状

> task-id：202605270000-v1.2-W2-analyzer-framework
> main HEAD：`819647a`

---

## 1. W1 spike 实测产出

| 项 | 文件 | 状态 |
|---|---|---|
| spike Go LSP client | `pkg/analyzer/spike/lsp_smoke.go` | ✅ 验通（待 W2 升 production）|
| Java docker | `deployments/docker/worker-java/Dockerfile` | ✅（用 snapshots/latest）|
| Rust docker | `deployments/docker/worker-rust/Dockerfile` | ✅（rust-analyzer rustup 装）|
| docker compose spike | `deployments/docker/docker-compose.spike.yml` | ✅ |
| Rust fixture | `example/testdata/rust-spike/` | ✅ UserService impl Repository |
| Java fixture | `example/testdata/java-spike/Sample.java` | ✅ 同语义 fixture |

## 2. W1 spike 4 个坑

| # | 现象 | spike 临时处理 | W2 production 修法 |
|---|---|---|---|
| 1 | jdt.ls URL 固定 milestone 404 | snapshots/latest（不稳）| 锁 milestone 1.41.0（known-good）|
| 2 | ARM64 host 需 `config_linux_arm` | spike 加 isArm() | `runtime.GOARCH` 检测 + Mac 支持 |
| 3 | jdt.ls JVM 启动需 5+ -D flag | spike hardcoded 加 | analyzer 包内 const slice |
| 4 | exec.Command 不展开 glob | spike 用 `filepath.Glob` | 同 W2 production |

## 3. v1.1 main 现状（不阻塞 W2）

- pkg/analyzer/golang/（Go analyzer）：稳定不动
- pkg/analyzer/treesitter/{java,rust}.go：保留 fallback
- pkg/analyzer/registry.go：W2 加 java-jdt / rust-analyzer 注册（feature flag 控制）
- internal/config/config.go：W2 加 `JavaEngine` / `RustEngine` flag

## 4. 现有 Analyzer interface（不改）

`pkg/analyzer/analyzer.go`：

```go
type Analyzer interface {
    Language() string
    Analyze(ctx context.Context, rootDir string) (*irv1.AnalysisResult, error)
}
```

W2 新 Analyzer 实现：
- `JdtAnalyzer.Language() = "java-jdt"`
- `RustAnalyzerAnalyzer.Language() = "rust-analyzer"`
- `Analyze()` stub 实现：起 LSP 进程 + initialize + return empty AnalysisResult（W3+ 填实）
