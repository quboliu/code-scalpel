# 04-验证：v1.2 W8 — Rust NodeType 产出

> task-id：202605262113-v1.2-W8-rust-nodetype

## 构建

- [x] `go build ./pkg/analyzer/rustanalyzer/...` ✅
- [x] `go vet ./pkg/analyzer/rustanalyzer/...` ✅

## 单测

- [x] `go test ./pkg/analyzer/rustanalyzer/... -count=1` ✅ `ok pkg/analyzer/rustanalyzer 0.156s`
- [x] symbols_test 含 ≥10 NodeType assert（实测 ≥10 NodeType 种类 emit）
- [x] mock LSP server fixture 覆盖：struct / enum / trait / fn / method / field / const / mod / generic / static

## 词表实测

`rg -o "NodeType_NODE_TYPE_[A-Z_]+" pkg/analyzer/rustanalyzer --glob '*.go' --glob '!**/*_test.go' | sort -u`：

```
NodeType_NODE_TYPE_CONSTANT
NodeType_NODE_TYPE_ENUM
NodeType_NODE_TYPE_FIELD
NodeType_NODE_TYPE_FILE
NodeType_NODE_TYPE_FUNCTION
NodeType_NODE_TYPE_INTERFACE
NodeType_NODE_TYPE_METHOD
NodeType_NODE_TYPE_MODULE
NodeType_NODE_TYPE_STRUCT
NodeType_NODE_TYPE_TYPE_PARAM
NodeType_NODE_TYPE_UNSPECIFIED   ← sentinel，不计
NodeType_NODE_TYPE_VARIABLE
```

唯一 NodeType 种类（排除 UNSPECIFIED）：**11** ≥10 ✅

## ADR 同步

- [x] `docs/adr/0003-vocabulary-coverage-matrix.md` Rust 列 11 单元格升级
- [x] v0.6.0 history 行追加

## 实际验证结果

✅ 代码层 ≥10 NodeType 验收门槛达成。e2e 真跑 snapshot 留 W11（Rust e2e in docker）。
