# 05-交付：v1.2 W10 — Rust EdgeType batch 2

> task-id：202605262146-v1.2-W10-rust-edgetype-batch2

## 状态

✅ **已闭环**：Rust analyzer EdgeType emit **14 unique** 种类 ≥12 验收（W9 7 + W10 新增 7）。

## 变更总览

### 新增

- `pkg/analyzer/rustanalyzer/signatures.go`：parseMethodSignatures + parseFieldSignatures
  - rust-analyzer fn detail 解析（`fn(name: &str) -> User`）→ ACCEPTS / RETURNS
  - rust-analyzer field detail 解析（`String`）→ FIELD_OF_TYPE
  - receiver `self` / `&self` / `&mut self` 不算 ACCEPTS（Rust 语义）
- `pkg/analyzer/rustanalyzer/signatures_test.go`：4 种 receiver + 泛型 + Box<dyn> 覆盖
- `pkg/analyzer/rustanalyzer/callhierarchy.go`：fetchRustOutgoingCalls 镜像 Java W5
  - prepareCallHierarchy + callHierarchy/outgoingCalls
  - target ID 解析 callHierarchy item URI + range → fn/method Node Id
  - isolated 模式下 silent skip 空响应
- `pkg/analyzer/rustanalyzer/callhierarchy_test.go`：mock LSP 验证协议解析
- `pkg/analyzer/rustanalyzer/heuristics.go`：3 个 Tier 2 函数
  - parseGenericBounds：CONSTRAINS（`<T: Bound>` + `where T: Bound`）
  - parseTypeAssertions：TYPE_ASSERTS（`expr as TargetType`）
  - parseConversions：CONVERTS_TO（`.into()` + `Type::from()`）
- `pkg/analyzer/rustanalyzer/heuristics_test.go`：3 类 × 3+ 变体

### 修改

- `pkg/analyzer/rustanalyzer/analyzer.go`：接入 5 个新边产出 hook + callHierarchy
  per-fn/method 循环 + `analyzerVersion = "rustanalyzer-w10"`
- `pkg/analyzer/rustanalyzer/analyzer_test.go`：端到端 mock LSP 含 fn detail +
  callHierarchy 响应 + 源码 cast/where，assert 累计 ≥12 unique EdgeType

### ADR-0003

- Rust EdgeType 列 7 单元格升级：CALLS / ACCEPTS / RETURNS / FIELD_OF_TYPE ✅；
  CONSTRAINS / TYPE_ASSERTS / CONVERTS_TO ⚠️（Tier 2）
- v0.6.2 history 行追加

## EdgeType 全集（实测 14 unique）

| EdgeType | Tier | 来源 | provenance |
|---|---|---|---|
| CONTAINS | 1 | W8 symbols + W9 edges file→mod | static |
| DEFINES | 1 | W8 symbols struct→field/method/variant | static |
| TYPE_PARAM_OF | 1 | W8 symbols TYPE_PARAM→host | static |
| DECLARES | 1 | W9 edges file→top-level | static |
| IMPORTS | 2 | W9 imports `use` regex | heuristic_rust_use_regex |
| IMPLEMENTS | 2 | W9 edges `impl Trait for` regex | heuristic_rust_impl_regex |
| EXTENDS | 2 | W9 edges supertrait regex | heuristic_rust_supertrait_regex |
| ACCEPTS | 1 | W10 signatures fn detail param | static |
| RETURNS | 1 | W10 signatures fn detail `-> T` | static |
| FIELD_OF_TYPE | 1 | W10 signatures field detail | static |
| CALLS | 1 | W10 callhierarchy LSP outgoingCalls | static |
| CONSTRAINS | 2 | W10 heuristics generic/where bound regex | heuristic_rust_generic_bound_regex |
| TYPE_ASSERTS | 2 | W10 heuristics `as T` regex | heuristic_rust_as_regex |
| CONVERTS_TO | 2 | W10 heuristics `.into()` / `Type::from()` regex | heuristic_rust_into_regex / heuristic_rust_from_regex |

## 闭环结论

### 已闭环

- ≥12 EdgeType 代码层达成（实测 14）
- mock 单测全过（含 callHierarchy 协议模拟）
- ADR-0003 Rust 列同步
- analyzerVersion = `rustanalyzer-w10`

### 留给后续

- W12：mock-vs-real gap 修 + W11 baseline 真跑落 baseline
- W13-W14：Worker.executeJob 集成 + LSP client server-notif routing + workspace import command（修复 Java W6.1 deferred + Rust 同型问题）
- W15-W16：双语言 e2e + benchmark + v1.2 tag

## 派单回顾

- codex（gpt-5.5 high, sandbox workspace-write）独跑 worktree `feat/w10-rust-edges-batch2`：
  ~12 min 完成（含大量 verbose 总结 diff dump）
- 单 codex 设计：W10 全部改 `pkg/analyzer/rustanalyzer/`，没有 disjoint 任务可并行
- Claude（main）：合并代码 + 维持 task docs Claude 版本 + ADR + commit
