# 01-需求：v1.2 W10 — Rust EdgeType batch 2

> task-id：202605262146-v1.2-W10-rust-edgetype-batch2
> 等级：A

## 背景

W9（commit 56352e0）已 ship Rust 7 EdgeType。W10 镜像 Java W5（commit 30340eb）模式继续补 batch 2，目标累计 ≥12 EdgeType 种类。

## 目标

新增 ≥5 EdgeType：

- **Tier 1**（rust-analyzer 静态语义）：
  - `CALLS`（fetchOutgoingCalls 镜像 Java W5；callHierarchy 可能在 isolated 模式返空，仍 ship hook）
  - `ACCEPTS`（fn detail 解析：`fn(name: &str)` → method → param type）
  - `RETURNS`（fn detail 解析：`-> Vec<u8>` → method → return type）
  - `FIELD_OF_TYPE`（field detail：`name: String` → field → type）
- **Tier 2**（源码 regex 启发）：
  - `CONSTRAINS`（regex `where T: Bound` / `<T: Bound>` → typeparam → trait）
  - `TYPE_ASSERTS`（regex `\w+\s+as\s+\w+` → method → target type）
  - `CONVERTS_TO`（regex `\.into\(\)` / `From::from\(` → method → target type）

analyzerVersion 升 `rustanalyzer-w10`。

## 非目标

- PANICS_WITH（Rust panics 语义与 Java throws 不同 — `panic!` 是 macro，`Result<_, E>` 是返回；按 ADR-0001 PANICS_WITH 定义 N/A 留 v1.3）
- READS / WRITES / CAPTURES / INSTANTIATES（留 W12 Tier 2 batch 收口或不做）
- e2e baseline 真跑（W11 follow-up sub-commit）

## 输入输出

- 输入：W8/W9 emit 的 Node + 源 `.rs` 文件内容 + rust-analyzer callHierarchy 响应
- 输出：`AnalysisResult.Edges` 累计 ≥12 unique EdgeType 种类

## 影响范围

- 新增：`pkg/analyzer/rustanalyzer/signatures.go` + `signatures_test.go`（detail 解析 + ACCEPTS/RETURNS/FIELD_OF_TYPE）
- 新增：`pkg/analyzer/rustanalyzer/callhierarchy.go` + `callhierarchy_test.go`（CALLS）
- 新增：`pkg/analyzer/rustanalyzer/heuristics.go` + `heuristics_test.go`（CONSTRAINS / TYPE_ASSERTS / CONVERTS_TO Tier 2）
- 修改：`pkg/analyzer/rustanalyzer/analyzer.go`（接入 + analyzerVersion）
- ADR-0003：Rust EdgeType 列对应行升 ✅/⚠️

## 验收

- 三连 PASS
- `rg "EdgeType_EDGE_TYPE_" pkg/analyzer/rustanalyzer ...` 累计 ≥12 unique (excl. UNSPECIFIED)
- ADR-0003 Rust 列 7+ 单元格升级
