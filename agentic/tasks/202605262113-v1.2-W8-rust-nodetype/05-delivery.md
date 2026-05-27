# 05-交付：v1.2 W8 — Rust NodeType 产出

> task-id：202605262113-v1.2-W8-rust-nodetype

## 状态

✅ **已闭环**：rust-analyzer documentSymbol → IR Node 镜像 Java W3 模式实现，emit 11 NodeType 种类 ≥10 验收。

## 变更总览

### 新增

- `pkg/analyzer/rustanalyzer/symbols.go`：parseDocumentSymbols + mapSymbolToNode + LSP kind 1-26 switch + 递归 walk + parent_id 维护
- `pkg/analyzer/rustanalyzer/symbols_test.go`：mock LSP server 给定 12 种 kind 嵌套 fixture，assert ≥10 NodeType + parent_id 关系正确
- `example/testdata/rust-spike/src/lib.rs`：pub mod 声明
- `example/testdata/rust-spike/src/models/mod.rs` + `models/user.rs`：struct User + enum Role + const MAX_USERS + impl
- `example/testdata/rust-spike/src/traits.rs`：trait Greeter + impl 泛型 + type alias

### 修改

- `pkg/analyzer/rustanalyzer/analyzer.go`：documentSymbol 响应接入 parseDocumentSymbols + FILE 节点 + MODULE 节点（crate-relative path 推 module 名）；`analyzerVersion = "rustanalyzer-w8"`
- `pkg/analyzer/rustanalyzer/analyzer_test.go`：Analyze 端到端断言 ≥10 NodeType
- `example/testdata/rust-spike/Cargo.toml`：补全 [package] + [[bin]]
- `example/testdata/rust-spike/src/main.rs`：精简为 use lib + 调用入口

### ADR-0003

- Rust 列 11 单元格升级：MODULE / FILE / STRUCT / INTERFACE / FUNCTION / METHOD / FIELD / VARIABLE / CONSTANT / ENUM / TYPE_PARAM
- v0.6.0 history 行追加

## IR Node id 约定（W9-W10 复用）

- `file:<absPath>`
- `mod:<crate>::<module>`
- `struct:<crate>::<module>::<Name>`
- `enum:<crate>::<module>::<Name>`
- `trait:<crate>::<module>::<Name>`
- `fn:<crate>::<module>::<Name>`
- `method:<owner_id>.<Name>`
- `field:<struct_id>.<Name>`
- `const:<owner_id>.<Name>`
- `static:<crate>::<module>::<Name>`
- `typeparam:<owner_id>::<Name>`

crate 名从 Cargo.toml `[package].name` 取，fallback "crate"。

## 闭环结论

### 已闭环

- ≥10 NodeType 代码层达成（实测 11）
- mock 单测全过
- ADR-0003 Rust 列同步
- 5+1 task docs 齐

### 留给后续

- W9-W10：Rust EdgeType batch（CONTAINS/DECLARES/IMPORTS/IMPLEMENTS/EXTENDS + CALLS/ACCEPTS/RETURNS 等）
- W11：Rust e2e in docker（镜像 W6 harness；可能撞 W6 同型 workspace bootstrap 坑）

## 派单回顾

- codex（gpt-5.5 high, sandbox workspace-write）独跑 worktree `feat/w8-rust-nodetype`：84,346 tokens / ~7 min 完成代码 + 单测 + fixture
- Explore subagent 前置：W3 Java NodeType 落点 + W7 Rust framework gap + rust-analyzer kind 映射 + fixture 镜像基线（精确派单 prompt 基础）
- Claude（main worktree）：docs 撰写 + 合并 + ADR + commit
