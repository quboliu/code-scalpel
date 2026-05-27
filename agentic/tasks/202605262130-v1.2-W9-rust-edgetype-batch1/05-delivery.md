# 05-交付：v1.2 W9 — Rust EdgeType batch 1

> task-id：202605262130-v1.2-W9-rust-edgetype-batch1

## 状态

✅ **已闭环**：Rust analyzer EdgeType emit 7 unique 种类 ≥5 验收。

## 变更总览

### 新增

- `pkg/analyzer/rustanalyzer/edges.go`：containsEdges / declaresEdges / implementsEdges /
  extendsEdges 四个派生函数
- `pkg/analyzer/rustanalyzer/imports.go`：parseImports + isExternalRustUse
- `pkg/analyzer/rustanalyzer/edges_test.go`：containsEdges/declaresEdges 派生 + simple/qualified target
  resolution 单测
- `pkg/analyzer/rustanalyzer/imports_test.go`：5+ use 语句变体

### 修改

- `pkg/analyzer/rustanalyzer/analyzer.go`：在 documentSymbol 响应处理循环里接入 5 个 W9 edges
  产出 hook + `analyzerVersion = "rustanalyzer-w9"`
- `pkg/analyzer/rustanalyzer/analyzer_test.go`：端到端 mock LSP fixture 含 use/impl/trait
  supertrait，assert ≥5 EdgeType 种类

### ADR-0003

- Rust EdgeType 7 单元格升级：CONTAINS / DEFINES / DECLARES / TYPE_PARAM_OF ✅；
  IMPORTS / IMPLEMENTS / EXTENDS ⚠️（Tier 2 regex heuristic）
- v0.6.1 history 行追加

## EdgeType 产出全集（实测 7 unique 非 UNSPECIFIED）

| EdgeType | 来源 | Tier | provenance |
|---|---|---|---|
| CONTAINS | symbols.go (W8) + edges.go (W9 file→mod) | 1 | static |
| DEFINES | symbols.go (W8) struct→field/method 等 | 1 | static |
| TYPE_PARAM_OF | symbols.go (W8) | 1 | static |
| DECLARES | edges.go (W9) file→top-level | 1 | static |
| IMPORTS | imports.go (W9) `use` regex | 2 | heuristic_rust_use_regex |
| IMPLEMENTS | edges.go (W9) `impl Trait for` regex | 2 | heuristic_rust_impl_regex |
| EXTENDS | edges.go (W9) supertrait regex | 2 | heuristic_rust_supertrait_regex |

## 闭环结论

### 已闭环

- ≥5 EdgeType 代码层达成（实测 7）
- mock 单测全过
- ADR-0003 Rust 列同步
- W11 harness 与 W9 完全并行 disjoint ship（已 commit db406a0）

### 已发现 / 待后续

- W8 silently emitted CONTAINS / DEFINES / TYPE_PARAM_OF（W8 交付文档未明示）→ 已在 W9 ADR
  入账修正
- W10 候选：CALLS / ACCEPTS / RETURNS / FIELD_OF_TYPE / CONSTRAINS / TYPE_ASSERTS / CONVERTS_TO
- W11 baseline docker 真跑 follow-up

## 派单回顾

- codex（gpt-5.5 high, sandbox workspace-write）独跑 worktree `feat/w9-rust-edges-batch1`：
  ~8.5 min 完成（包含一次自修：测试期望 `test::` 前缀错配 `crate::` → codex 自动修正
  test 不改业务逻辑）
- 与 W11 codex 完全并行 disjoint：W9 改 pkg/analyzer/rustanalyzer/，W11 加 cmd/spike-rust/ + scripts/
- Claude（main worktree）：合并代码 + 维持 Claude 自写的 task docs（codex 也生成了一套 task docs
  但偏简略，main 保留 Claude 完整版本）+ ADR + commit

## 三方协作复盘

- 此 PR 是 v1.2 sprint 内首次双 codex 真并行：W9 + W11 同时跑 ~3-8 min
- 用户硬需求"确保它没有卡住"按以下纪律执行：（1）派后 5s + 25s 双 sanity check CPU /
  log 增长；（2）Monitor 挂着 tail -f log | grep "tokens used|FAIL|^ok"；（3）W9 中途撞 FAIL
  时 codex 自修，未阻塞
- 用户 directive "并行的任务可以派遣 codex"：W9（pkg/analyzer/rustanalyzer/）与 W11
  （cmd/spike-rust/ + scripts/）文件层 disjoint，是 v1.2 内最干净的并行机会
