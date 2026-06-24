# 02-现状分析：v1.2 W7 Rust analyzer framework

> task-id：202605261221-v1.2-W7-rust-analyzer-framework

## 1. 当前 Rust analyzer 状态

`pkg/analyzer/rustanalyzer/` 已存在 W2 stub：

- `RustAnalyzerAnalyzer`、`RaConfig`、`DefaultConfig()`、`New()` 已存在。
- `Analyze` 当前只启动 `rust-analyzer`、`initialize`、`shutdown`，然后返回空 IR。
- 当前没有 `ra_process.go`，命令构建逻辑直接写在 `Analyze` 中。
- 当前没有 `files.go`，不会发现 `.rs` 文件，也不会 `didOpen` / `documentSymbol`。
- 当前 `AnalysisResult` 未设置 `AnalyzerVersion`、`AnalyzedAt`、`Metrics`。

## 2. Java JDT 模板要点

`pkg/analyzer/javajdt/` 已是 W6 完整实现，W7 只取框架层模式：

- `analyzer.go`：统一 defaults、LSP 初始化、逐文件 `didOpen`、请求 LSP、填 metrics、shutdown。
- `jdt_process.go`：将子进程命令构建从主流程拆开。
- `files.go`：集中处理 source walk 与跳过缓存 / build 目录。
- `analyzer_test.go`：通过临时 mock LSP server 验证 analyzer 主流程。

Rust W7 不复制 Java 的符号映射、type hierarchy、call hierarchy、heuristic edges。

## 3. 共用 LSP client 状态

`pkg/analyzer/lsp/client.go` 已提供：

- `NewClient(name, args)`：启动 stdio LSP 子进程。
- `Initialize(ctx, rootURI, capabilities)`：发送 initialize 和 initialized。
- `Request(ctx, method, params)` 与 `Notify(method, params)`。
- `Shutdown(ctx)` 与 `Close()`。

W7 必须复用该 client。

## 4. worker-rust 镜像状态

`deployments/docker/worker-rust/Dockerfile` 当前基于 `rust:1.93-slim-bookworm`，通过：

```dockerfile
RUN rustup component add rust-analyzer
```

安装 rust-analyzer。也就是说当前镜像不是 `cargo install --version`，而是随 Rust 1.93 toolchain 的 rustup component 锁定。

## 5. 影响范围

| 范围 | 处理 |
|---|---|
| `pkg/analyzer/rustanalyzer/` | 本任务修改 |
| `pkg/analyzer/lsp/` | 只复用，不修改 |
| `pkg/analyzer/javajdt/` | 只读取，不修改 |
| worker / registry / cmd | 不修改 |

## 6. 已知问题

- W2 Rust stub 不处理空项目优化；无 `.rs` 也会尝试起 LSP。
- W2 Rust stub 没有请求 `documentSymbol`，无法为 W8 的节点映射提供稳定测试入口。
- W2 Rust stub 的 shutdown defer 逻辑较绕，W7 可按 Java JDT 风格简化。
