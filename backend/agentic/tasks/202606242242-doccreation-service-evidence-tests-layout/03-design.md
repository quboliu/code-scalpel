# 方案设计

## 候选方案

### 方案 A：保持现状

不拆 evidence 测试。优点是零改动；缺点是 `service_test.go` 继续混杂 source/evidence、template sanitize、template recommendation 等测试。

### 方案 B：移动 evidence/provenance 测试

新增 `service_evidence_test.go`，移动 source ID、diagram ID、EvidenceRefs、citation footnote 与 proposal namespace chain 相关 6 个测试。

### 方案 C：同时移动 template sanitize / recommendation 测试

优点是能进一步压低 `service_test.go`；缺点是 template sanitize 和 recommendation 分别贴近 `templates.go` 与 `plans.go`，应作为后续独立切片。

## 最终方案

采用方案 B。

理由：

- 6 个测试都围绕 Proposal / Revision provenance 与 evidence helper 行为。
- 变更只涉及测试文件移动，风险低。
- 与既有 `service_preview_test.go`、`service_trace_test.go`、`service_generation_test.go` 等拆分风格一致。

## 实施切片

1. 新增 `pkg/api/doccreation/service_evidence_test.go`。
2. 移动 6 个 source/evidence/provenance 测试。
3. 添加最小 imports：`encoding/json`、`strings`、`testing`、`uuid`。
4. 运行 gofmt、定位检查、测试、构建和 diff 检查。

## 变更点

- 新增文件：`pkg/api/doccreation/service_evidence_test.go`
- 修改文件：`pkg/api/doccreation/service_test.go`

## 接口 / 数据结构变更

无。

## 兼容性

测试函数名保持不变，Go test 发现与执行行为保持不变。

## 回滚方案

如验证失败，将 6 个测试函数放回 `service_test.go` 并删除 `service_evidence_test.go`。

## 验证方案

- `rg -n "TestSourceProjectIDsFromPatch|TestDiagramSetIDsFromPlanJSON|TestSourceEvidenceRefs|TestGenerationEvidenceRefsIncludesTemplates|TestEnsureCitationFootnotesInMarkdown|TestProposalNamespaceChainIncludesDrawWhenDiagramRefsExist" pkg/api/doccreation/*test.go`
- `gofmt -w pkg/api/doccreation/service_test.go pkg/api/doccreation/service_evidence_test.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
