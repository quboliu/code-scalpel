# 验证记录

## 静态检查

- `gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/evidence.go`：通过。
- `rg` 定位检查：`sourceEvidenceRefs`、`generationEvidenceRefs`、`ensureCitationFootnotesInMarkdown`、`citationEvidenceRefs`、`evidenceFootnoteText`、`nextEvidenceCitationID`、`evidenceFallbackID`、`evidenceFallbackLabel`、`evidenceTemplateLabel`、`proposalNamespaceChain`、`shortEvidenceID` 均位于 `evidence.go`。
- `git diff --check`：通过。

## 测试

- `go test -count=1 ./pkg/api/doccreation`：通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`：通过。

## 构建

- `go build ./cmd/server`：通过。
- 构建产物 `server` 未被 Git 跟踪，已删除。

## 文件体量

- `pkg/api/doccreation/service.go`：674 行。
- `pkg/api/doccreation/evidence.go`：206 行。

## 结论

本轮为同 package 内 evidence/provenance 纯 helper 的机械搬迁。测试、构建和 diff 检查均通过，未发现行为回归证据。
