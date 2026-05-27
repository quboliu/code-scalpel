# 04-验证：v1.2 W10 — Rust EdgeType batch 2

> task-id：202605262146-v1.2-W10-rust-edgetype-batch2

## 构建

- [x] `go build ./pkg/analyzer/rustanalyzer/...` PASS
- [x] `go vet ./pkg/analyzer/rustanalyzer/...` PASS

## 单测

- [x] `go test ./pkg/analyzer/rustanalyzer/... -count=1` PASS `ok pkg/analyzer/rustanalyzer 0.253s`
- [x] signatures_test PASS（self/&self/&mut self/self receiver 4 种 + 泛型 + Box<dyn>）
- [x] callhierarchy_test PASS（mock prepareCallHierarchy + outgoingCalls）
- [x] heuristics_test PASS（CONSTRAINS + TYPE_ASSERTS + CONVERTS_TO 各 3+ 变体）
- [x] analyzer_test 端到端累计 14 unique EdgeType assert

## 词表实测

unique 非 UNSPECIFIED：**14** ≥12 ✅

```
ACCEPTS / CALLS / CONSTRAINS / CONTAINS / CONVERTS_TO / DECLARES / DEFINES /
EXTENDS / FIELD_OF_TYPE / IMPLEMENTS / IMPORTS / RETURNS / TYPE_ASSERTS / TYPE_PARAM_OF
```

## ADR 同步

- [x] `docs/adr/0003-vocabulary-coverage-matrix.md` Rust EdgeType 7 单元格升级
  - `CALLS` / `ACCEPTS` / `RETURNS` / `FIELD_OF_TYPE` → ✅
  - `CONSTRAINS` / `TYPE_ASSERTS` / `CONVERTS_TO` → ⚠️（Tier 2 regex）
- [x] v0.6.2 history 行追加

## callHierarchy 真跑风险

codex 说明：本轮 mock LSP 验证协议解析；真实 rust-analyzer isolated 模式下
prepareCallHierarchy 大概率返空数组（不是 error），实现 silent skip。这与 jdt.ls
isolated 模式行为一致。完整 workspace bootstrap fix 留 W14 与 Worker integration
一起做。

## 实际验证结果

✅ 全部代码层验收通过。
