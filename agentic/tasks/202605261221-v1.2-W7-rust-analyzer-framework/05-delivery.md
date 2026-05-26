# 05-交付总结：v1.2 W7 Rust analyzer framework

> task-id：202605261221-v1.2-W7-rust-analyzer-framework
> 状态：✅ 已闭环，未提交 git commit（按用户要求）

本任务已将 `pkg/analyzer/rustanalyzer/` 从 W2 stub 升级为 W7 rust-analyzer LSP 框架：`Analyze` 现在会先遍历 `.rs` 文件，空项目直接返回 `Language=rust`、`AnalyzerVersion=rustanalyzer-w7` 的空结果；非空项目会复用 `pkg/analyzer/lsp.Client` 启动 rust-analyzer，完成 `initialize`、逐文件 `textDocument/didOpen`、`textDocument/documentSymbol` 与 `shutdown`。W7 不解析 DocumentSymbol，也不产 NodeType / EdgeType，保持 0 nodes / 0 edges，留给 W8 之后实现。

新增 `ra_process.go` 将 rust-analyzer 命令构建从主流程拆出，并记录当前 `worker-rust` Dockerfile 的版本策略：`rust:1.93-slim-bookworm` + `rustup component add rust-analyzer`，对应常量 `RustAnalyzerVersion = "rustup-component-rust-1.93"`。新增 `files.go` 负责 `.rs` 文件发现，并跳过 `target`、`.git`、`.cargo`、`.idea`、`.vscode`、`node_modules` 等缓存目录。测试已覆盖默认配置、命令构建、空项目返回、文件遍历跳过目录，以及 mock LSP 的 initialize / didOpen / documentSymbol / shutdown 通路。

验证已通过：`go test ./pkg/analyzer/rustanalyzer/...`、`go build ./...`、`go vet ./...`。本轮按要求未执行 git commit，也未修改 worker、registry、cmd 或 Java 引擎。
