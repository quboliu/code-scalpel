# 04-验证：v1.2 W5 — Java EdgeType batch 2

> task-id：202605260525-v1.2-W5-java-edgetype-batch2

## 验证命令

```bash
cd /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel
GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go build ./pkg/analyzer/javajdt/...
GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go test ./pkg/analyzer/javajdt/... -v -count=1
GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go vet ./pkg/analyzer/javajdt/...
```

## 验收门槛

- ✅ build / test / vet 全过
- ✅ 单测覆盖 9 EdgeType + TYPE_PARAM 节点（每项 ≥ 1 case）
- ✅ Tier 1 边 provenance=static
- ✅ Tier 2 边 provenance=heuristic_java_*

## 实际结果

2026-05-26 已在当前 dedicated worktree 执行。仓库实际路径为 `/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel.w5-gpt55h`，不是模板命令中的 `/workspace`。

| 项 | 命令 | 结果 |
|---|---|---|
| build | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go build ./pkg/analyzer/javajdt/...` | ✅ 通过 |
| test | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go test ./pkg/analyzer/javajdt/... -v -count=1` | ✅ 通过，所有 javajdt 单测 PASS |
| vet | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go vet ./pkg/analyzer/javajdt/...` | ✅ 通过 |
| 覆盖扫描 | `rg -o "EdgeType_EDGE_TYPE_[A-Z_]+|NodeType_NODE_TYPE_[A-Z_]+" pkg/analyzer/javajdt --glob '*.go' --glob '!**/*_test.go' ...` | ✅ Java JDT 当前非测试实现引用 11 个 NodeType（不含 UNSPECIFIED）/ 15 个 EdgeType（不含 UNSPECIFIED） |

## 单测覆盖确认

- ✅ `signatures_test.go` 覆盖 ACCEPTS / RETURNS / PANICS_WITH / FIELD_OF_TYPE / `splitParamTypes` 泛型逗号 balance / `canonicalTypeID`
- ✅ `callhierarchy_test.go` 覆盖 CALLS、`provenance=static`、local/external URI 判定
- ✅ `heuristics_test.go` 覆盖 CONSTRAINS / TYPE_ASSERTS / CONVERTS_TO，以及 cast enclosing method
- ✅ `symbols_test.go` 覆盖 TYPE_PARAM 节点与 TYPE_PARAM_OF 边方向
- ✅ `analyzer_test.go` mock LSP 覆盖 `textDocument/prepareCallHierarchy` 与 `callHierarchy/outgoingCalls`

## 验证结论

W5 验收门槛已闭环：build/test/vet 全过；新增 1 NodeType + 9 EdgeType 均有单测覆盖；Tier 1 / Tier 2 provenance 按设计产出。
