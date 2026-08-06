# 01-需求：v1.2 W8 — Rust NodeType 产出

> task-id：202605262113-v1.2-W8-rust-nodetype
> 等级：A

## 背景

v1.2 sprint 切到 Rust。W7（commit 3b5c2bc）已完成 framework：rust-analyzer 进程启动 + LSP 协议 + Initialize/didOpen/documentSymbol/shutdown 全链路打通，但 `analyzer.go:99-107` 拿到 documentSymbol 响应后**直接丢弃**，emit 0 NodeType。

W8 任务是把 documentSymbol 输出真正映射成 IR Node，镜像 v1.2 W3（Java JDT NodeType）的实现路径。

## 目标

- Rust analyzer `Analyze()` 在 fixture `example/testdata/rust-spike/` 上 emit **≥10 NodeType 种类**
- 单测覆盖：mock LSP server 给定 documentSymbol → assert 出节点种类齐全
- analyzerVersion 升 `rustanalyzer-w8`

## 非目标

- EdgeType（留给 W9-W11）
- Tier 2 启发（Rust unsafe / macro / lifetimes 等留给后续）
- callHierarchy / typeHierarchy（W10+）

## 输入输出

- 输入：rust-spike fixture（lib.rs / main.rs / 子模块 / Cargo.toml）
- 输出：`*irv1.AnalysisResult` 含 `Nodes` 覆盖：
  - FILE / MODULE / STRUCT / INTERFACE（trait 复用）/ ENUM / FUNCTION / METHOD / FIELD / CONSTANT / TYPE_PARAM
  - 加分：PARAMETER / VARIABLE

## 影响范围

- 新增：`pkg/analyzer/rustanalyzer/symbols.go` + `symbols_test.go`
- 修改：`pkg/analyzer/rustanalyzer/analyzer.go`（接入 parseDocumentSymbols）
- 新增 fixture：`example/testdata/rust-spike/` 扩充（lib.rs + 子模块 + trait + enum + 泛型 + const）
- ADR-0003：Rust 列 +≥10 NT 标记 ✅

## 约束

- 镜像 Java 端实现模式（`pkg/analyzer/javajdt/symbols.go:62-199`）
- LSP SymbolKind 标准 1-26：codex 需实测确认 rust-analyzer 对每个 Rust 语法对象用哪个 kind
- 防 W6 同型坑：rust-analyzer 可能在缺 Cargo.toml workspace 时降级（detail 空 / 嵌套丢失）。fixture 必须有 valid Cargo.toml，单测用 mock 不受影响
- 落盘文档新加坡中文
- 不污染 `skills/`

## 风险

- rust-analyzer kind 映射与 Java 不同（trait 是 5/Class 还是有专用 kind？associated type / type alias 用什么 kind？）→ 派单要求 codex 用 mock 单测 + e2e 双轨验证
- impl 块是否产 NodeType（建议归并到所属 trait/struct，不单独产）

## 验收

- `go build ./pkg/analyzer/rustanalyzer/... ./cmd/spike-jdt/...` PASS
- `go test ./pkg/analyzer/rustanalyzer/...` PASS
- `rg "NodeType_NODE_TYPE_" pkg/analyzer/rustanalyzer --glob '*.go' --glob '!**/*_test.go'` ≥10 unique kinds
- ADR-0003 Rust 列 ✅ ≥10
