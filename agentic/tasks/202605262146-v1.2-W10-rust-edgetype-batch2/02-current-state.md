# 02-现状：v1.2 W10 — Rust EdgeType batch 2

> task-id：202605262146-v1.2-W10-rust-edgetype-batch2

## 现状

- W8（b8abe5c）：11 NodeType
- W9（56352e0）：7 EdgeType (CONTAINS / DECLARES / DEFINES / EXTENDS / IMPLEMENTS / IMPORTS / TYPE_PARAM_OF)
- W11（db406a0）：e2e harness ready
- analyzerVersion = `rustanalyzer-w9`

## 镜像基线：Java W5（commit 30340eb）

| Java W5 落点 | 关键逻辑 | Rust 镜像目标 |
|---|---|---|
| `javajdt/signatures.go` | regex 解析 method/field detail → ACCEPTS / RETURNS / FIELD_OF_TYPE / PANICS_WITH | `rustanalyzer/signatures.go`：解析 rust-analyzer fn/field detail |
| `javajdt/callhierarchy.go` | LSP prepareCallHierarchy + outgoingCalls → CALLS | `rustanalyzer/callhierarchy.go`：同 LSP 调用 |
| `javajdt/heuristics.go` | regex CONSTRAINS / TYPE_ASSERTS / CONVERTS_TO | `rustanalyzer/heuristics.go`：Rust 语法 regex |

## rust-analyzer detail 格式速记

通过实测 + LSP spec，rust-analyzer 在 documentSymbol 返回的 detail 字段：

- fn：`fn(name: &str, age: u32) -> User` 或 `fn() -> Result<Vec<u8>, Error>`
- method：同 fn，可能含 `self` / `&self` / `&mut self`
- field：`String` 或 `Vec<u8>` 或 `HashMap<String, User>`（仅类型，不含 `pub` 前缀）
- struct/enum/trait：可能含 generic `<T>` 或 `<T: Bound>`
- isolated 文件模式风险：detail 可能为空 → 需要 fallback 用 name 字段（W6.1 Java 经验复用）

## CallHierarchy 风险

- rust-analyzer prepareCallHierarchy 在缺 valid Cargo.toml 时大概率返空
- 但 W11 harness 已确保 Cargo.toml 存在；mock 单测可正常验通
- 真跑 snapshot 可能 CALLS = 0 → 留 W14 Worker integration + workspace bootstrap 一起修

## 已知 Rust 语法 regex 设计要点

- `CONSTRAINS`：
  - `<T: Bound1 + Bound2>` 在 fn / impl / struct / trait 头
  - `where T: Bound, U: Bound2` 在 fn / impl 头后
- `TYPE_ASSERTS`：`expr as TargetType`（不含字面量 cast 如 `0u32`）
- `CONVERTS_TO`：`expr.into()` / `TargetType::from(expr)` / `Vec::from(slice)`
