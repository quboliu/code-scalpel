# 验证记录

## 结构检查

执行：

```bash
rg -n "TestSourceProjectIDsFromPatch|TestDiagramSetIDsFromPlanJSON|TestSourceEvidenceRefs|TestGenerationEvidenceRefsIncludesTemplates|TestEnsureCitationFootnotesInMarkdown|TestProposalNamespaceChainIncludesDrawWhenDiagramRefsExist" pkg/api/doccreation/*test.go
```

结果：

- `TestSourceProjectIDsFromPatch` 位于 `service_evidence_test.go`
- `TestDiagramSetIDsFromPlanJSON` 位于 `service_evidence_test.go`
- `TestSourceEvidenceRefs` 位于 `service_evidence_test.go`
- `TestGenerationEvidenceRefsIncludesTemplates` 位于 `service_evidence_test.go`
- `TestEnsureCitationFootnotesInMarkdown` 位于 `service_evidence_test.go`
- `TestProposalNamespaceChainIncludesDrawWhenDiagramRefsExist` 位于 `service_evidence_test.go`
- `service_test.go` 不再包含这 6 个 source/evidence/provenance 测试函数

## 文件体积检查

执行：

```bash
wc -l pkg/api/doccreation/service_test.go pkg/api/doccreation/service_evidence_test.go pkg/api/doccreation/service_*_test.go | sort -n
```

结果：`service_test.go` 从 747 行降至 636 行，新增 `service_evidence_test.go` 为 120 行。

## 格式化

执行：

```bash
gofmt -w pkg/api/doccreation/service_test.go pkg/api/doccreation/service_evidence_test.go
```

结果：成功。

## 单包测试

执行：

```bash
go test -count=1 ./pkg/api/doccreation
```

结果：通过。

## 回归测试

执行：

```bash
go test -count=1 ./pkg/api/... ./pkg/agent/...
```

结果：通过。

## 构建验证

执行：

```bash
go build ./cmd/server
rm -f server
```

结果：构建通过，已删除本地构建产物。

## Diff 检查

执行：

```bash
git diff --check
```

结果：通过，无空白问题。

## 结论

本次变更只移动 source/evidence/provenance 服务测试，未改变 production Interface、业务 implementation 或数据结构。验证通过。
