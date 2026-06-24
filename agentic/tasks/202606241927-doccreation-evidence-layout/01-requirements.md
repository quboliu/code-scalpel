# 需求分析

## 背景

`pkg/api/doccreation/service.go` 经过多轮拆分后仍有 873 行，剩余内容主要是构造/依赖注入、通用归一化、Proposal markdown 渲染、JSON helper、evidence/provenance helper。Evidence 相关函数是纯函数，调用面集中在 Plan 生成和测试，适合继续独立拆分。

## 目标

- 新增 `pkg/api/doccreation/evidence.go`，集中承载 Document 生成 evidence refs、citation footnotes 和 Proposal namespace chain helper。
- 让 `service.go` 继续向“只保留构造和通用 helper”的方向收敛。
- 保持 Plan 生成的 `evidence_refs`、citation footnote 和 `namespace_chain` 行为不变。

## 非目标

- 不改 evidence JSON schema。
- 不改 markdown footnote 文案。
- 不改 Plan / Proposal / Revision 生成逻辑。
- 不处理 Dependabot 漏洞告警。

## 用户故事

作为维护者，我希望生成证据、引用脚注和 namespace chain 相关 helper 集中在一个 evidence Module 中，这样后续排查 Revision provenance 或引用脚注时，不需要穿过 Proposal markdown 渲染代码。

## 输入输出

- 输入：`service.go` 中 evidence/provenance 相关纯函数。
- 输出：新增 `evidence.go`，`service.go` 删除对应函数。

## 影响范围

- `pkg/api/doccreation/service.go`
- 新增 `pkg/api/doccreation/evidence.go`
- 本任务文档目录

## 约束

- 只做同 package 机械搬迁。
- 不改函数签名、返回结构、fallback 文案和 citation id 生成规则。
- `cleanStringArray` 仍留在 `service.go`，因为它被多个非 evidence helper 复用。

## 风险

- `shortEvidenceID` 只服务 evidence helper，应随 evidence 搬迁；但要确认没有其它调用者。
- `proposalNamespaceChain` 虽然名字带 Proposal，但语义是 provenance namespace，也随 evidence 搬迁更合理。
- import 调整错误会造成 build 失败。

## 验收

- `sourceEvidenceRefs`、`generationEvidenceRefs`、`ensureCitationFootnotesInMarkdown`、`citationEvidenceRefs`、`evidenceFootnoteText`、`nextEvidenceCitationID`、`evidenceFallbackID`、`evidenceFallbackLabel`、`evidenceTemplateLabel`、`proposalNamespaceChain`、`shortEvidenceID` 位于 `evidence.go`。
- `service.go` 不再承载上述函数。
- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
