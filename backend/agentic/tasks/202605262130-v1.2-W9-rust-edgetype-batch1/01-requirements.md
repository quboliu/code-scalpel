# 01-需求：v1.2 W9 — Rust EdgeType batch 1

> task-id：202605262130-v1.2-W9-rust-edgetype-batch1
> 等级：A

## 背景

W8（commit b8abe5c）已 ship Rust NodeType 11 种。EdgeType 全部为 0。
W9 镜像 Java W4 (commit 7c5db8a 之前) 模式，产出第一批容器/类型/导入边。

## 目标

- Rust analyzer 在 fixture `example/testdata/rust-spike/` 上 emit **≥5 EdgeType 种类**：
  - `CONTAINS`（Tier 1，从 W8 parent_id 派生：mod → submod / file → top-level / struct → field/method / enum → variant 等）
  - `DECLARES`（Tier 1：file → top-level struct/enum/trait/fn）
  - `IMPORTS`（Tier 2 regex：`use foo::bar` 语句）
  - `IMPLEMENTS`（Tier 2 regex：`impl Trait for Type`）
  - `EXTENDS`（Tier 2 regex：`trait Foo: Bar + Baz` 超 trait 约束）
- 单测覆盖：mock LSP server / 源码 fixture 各 assert 边产出
- analyzerVersion 升 `rustanalyzer-w9`

## 非目标

- CALLS / ACCEPTS / RETURNS / TYPE_PARAM_OF（留 W10 batch 2）
- READS / WRITES / CAPTURES / INSTANTIATES（留 W12 Tier 2 兜底）
- e2e snapshot 实跑（W11）

## 输入输出

- 输入：W8 emit 的 Node 列表 + 源 `.rs` 文件内容
- 输出：`AnalysisResult.Edges` 含 ≥5 EdgeType 种类

## 影响范围

- 新增：`pkg/analyzer/rustanalyzer/edges.go` + `edges_test.go`
- 新增：`pkg/analyzer/rustanalyzer/imports.go` + `imports_test.go`
- 修改：`pkg/analyzer/rustanalyzer/analyzer.go`（接入新边产出 + analyzerVersion）
- ADR-0003：Rust EdgeType 列对应行升 ✅/⚠️

## 约束

- 镜像 Java W4 模式：`pkg/analyzer/javajdt/imports.go` + `pkg/analyzer/javajdt/symbols.go` 中 CONTAINS/DECLARES 派生逻辑
- 边携带 `provenance` 属性：`static`（CONTAINS / DECLARES）或 `heuristic_rust_<具体>`（Tier 2）
- 不污染 `skills/`
- 落盘文档新加坡中文

## 风险

- `use crate::foo` 与 `use std::foo` 解析到的目标 ID 命名不一致 → fallback 用字符串 path 作 target，标 `is_external=true`
- `impl<T> Trait<T> for Foo<T>` 泛型 impl 的 target 解析（Trait 名要 strip 泛型）

## 验收

- `go build/vet/test ./pkg/analyzer/rustanalyzer/...` PASS
- `rg "EdgeType_EDGE_TYPE_" pkg/analyzer/rustanalyzer --glob '*.go' --glob '!**/*_test.go'` ≥5 unique kinds
- ADR-0003 Rust EdgeType 5 单元格升级
