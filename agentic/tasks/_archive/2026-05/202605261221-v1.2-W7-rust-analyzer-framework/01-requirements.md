# 01-需求分析：v1.2 W7 — Rust analyzer framework + rust-analyzer LSP client

> task-id：202605261221-v1.2-W7-rust-analyzer-framework

## 1. 背景

v1.2 路线已在 ADR-0007 决定 Rust 语义引擎选 `rust-analyzer`，并在 W2 建立共用 `pkg/analyzer/lsp/` 客户端与 `pkg/analyzer/rustanalyzer/` stub。W7 的目标是把 Rust 侧从 stub 推进到可跑通 rust-analyzer LSP 基础流程的框架：发现 `.rs` 文件，打开文件，并请求 `textDocument/documentSymbol`，为 W8 之后的 NodeType / EdgeType 映射打底。

## 2. 目标

- 在 `pkg/analyzer/rustanalyzer/` 内补齐 W7 框架文件：`analyzer.go`、`ra_process.go`、`files.go`、`analyzer_test.go`。
- `RustAnalyzerAnalyzer` 保持与 `JdtAnalyzer` 同型接口：`Language()`、`SupportedExtensions()`、`Analyze(ctx, rootDir)`。
- 复用 `pkg/analyzer/lsp.Client`，不新写 LSP client。
- `Analyze` 在没有 `.rs` 文件时返回空 `AnalysisResult`，不启动 rust-analyzer。
- 单测用 mock LSP server 跑通 `initialize`、`textDocument/didOpen`、`textDocument/documentSymbol`、`shutdown`。
- `AnalyzerVersion` 固定为 `rustanalyzer-w7`。

## 3. 非目标

- 不实施 Rust NodeType / EdgeType 映射；W8 之后处理。
- 不接入 worker、registry 或 `cmd/worker`；W14 处理。
- 不改 Java JDT 引擎。
- 不改 worker-rust Dockerfile，只读取其 rust-analyzer 安装方式并在代码常量中记录 W7 版本策略。

## 4. 输入

| 输入 | 用途 |
|---|---|
| `CLAUDE.md` | 工程纪律、文档语言与交付格式 |
| `agentic/tasks/202605260930-v1.2-engine-swap-kickoff/03-design.md` §2 | W7-W12 Rust 路线 |
| `docs/adr/0007-rust-engine-selection.md` | rust-analyzer 选型与 LSP 请求映射 |
| `pkg/analyzer/javajdt/` | W7 Rust 实施模板 |
| `pkg/analyzer/lsp/client.go` | 共用 LSP client |
| `deployments/docker/worker-rust/Dockerfile` | rust-analyzer 安装方式 |

## 5. 输出

| 路径 | 内容 |
|---|---|
| `pkg/analyzer/rustanalyzer/analyzer.go` | Rust analyzer 主流程 |
| `pkg/analyzer/rustanalyzer/ra_process.go` | rust-analyzer 子进程命令构建与版本常量 |
| `pkg/analyzer/rustanalyzer/files.go` | `.rs` 文件遍历与缓存目录跳过 |
| `pkg/analyzer/rustanalyzer/analyzer_test.go` | mock LSP 框架测试 |
| `agentic/tasks/202605261221-v1.2-W7-rust-analyzer-framework/` | 任务文档与命令记录 |

## 6. 约束

- 必须通过 `/usr/local/go/bin/go build ./...`、`/usr/local/go/bin/go vet ./...`、`/usr/local/go/bin/go test ./pkg/analyzer/rustanalyzer/...`。
- 文档使用新加坡中文。
- 不提交 git commit。
- 代码改动限定 Rust analyzer 包与本任务文档。

## 7. 风险

| 风险 | 缓解 |
|---|---|
| W7 不产节点，容易被误解为未分析 | 明确记录 W7 只验证 LSP 流程，IR 节点/边留到 W8 |
| rust-analyzer 真实版本由 rustup stable component 决定，不是固定 cargo version | 在 `ra_process.go` 记录 Dockerfile 当前策略为 `rustup component` 随 Rust 1.93 toolchain 锁定 |
| 空项目启动 rust-analyzer 浪费资源 | 先 walk `.rs`，无文件直接返空 |

## 8. 验收

- `Analyze` 空 Rust 项目返回 `Language=rust`、`AnalyzerVersion=rustanalyzer-w7`、0 files、0 nodes、0 edges。
- mock LSP 项目至少包含一个 `.rs` 文件，并确认 server 收到 `didOpen` 与 `documentSymbol`。
- 构建、vet、Rust analyzer 包单测全过。
