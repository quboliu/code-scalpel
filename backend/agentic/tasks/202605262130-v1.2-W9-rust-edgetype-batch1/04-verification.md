# 04-验证：v1.2 W9 — Rust EdgeType batch 1

> task-id：202605262130-v1.2-W9-rust-edgetype-batch1

## 构建

- [x] `go build ./pkg/analyzer/rustanalyzer/...` PASS
- [x] `go vet ./pkg/analyzer/rustanalyzer/...` PASS

## 单测

- [x] `go test ./pkg/analyzer/rustanalyzer/... -count=1` PASS `ok pkg/analyzer/rustanalyzer 0.156s`
- [x] edges_test PASS（CONTAINS/DECLARES/IMPLEMENTS/EXTENDS 派生 + 简名/全名 target 解析）
- [x] imports_test PASS（5 个 use 语句变体，含 `use std::` / `use crate::` / `use super::*` / `use self::` / `use foo::{...}`）
- [x] analyzer_test 端到端 ≥5 EdgeType 种类 assert

## 词表实测

`rg -o "EdgeType_EDGE_TYPE_[A-Z_]+" pkg/analyzer/rustanalyzer --glob '*.go' --glob '!**/*_test.go' | sort -u`：

```
edges.go:CONTAINS / DECLARES / EXTENDS / IMPLEMENTS
imports.go:IMPORTS
symbols.go:CONTAINS / DEFINES / TYPE_PARAM_OF / UNSPECIFIED（W8 silent emit）
```

unique 非 UNSPECIFIED kinds：**7** ≥5 ✅
（CONTAINS / DECLARES / DEFINES / EXTENDS / IMPLEMENTS / IMPORTS / TYPE_PARAM_OF）

## ADR 同步

- [x] `docs/adr/0003-vocabulary-coverage-matrix.md` Rust EdgeType 7 单元格升级
- [x] v0.6.1 history 行追加

## 实际验证结果

✅ 代码层 ≥5 EdgeType 验收门槛达成（实测 7）。

## 后续观察

- W8 symbols.go silently 产出 CONTAINS / DEFINES / TYPE_PARAM_OF 三类边（编写 W8 时未在交付文档中明示）→ W11 e2e baseline 真跑 snapshot 验证后再核实强度
- W10 batch 2 候选：CALLS / ACCEPTS / RETURNS / FIELD_OF_TYPE / TYPE_ASSERTS / CONVERTS_TO / CONSTRAINS
