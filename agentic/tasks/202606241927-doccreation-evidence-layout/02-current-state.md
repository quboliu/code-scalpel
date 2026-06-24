# 现状分析

## 当前实现位置

`service.go` 当前承载以下 evidence/provenance helper：

- `sourceEvidenceRefs`
- `generationEvidenceRefs`
- `ensureCitationFootnotesInMarkdown`
- `citationEvidenceRefs`
- `evidenceFootnoteText`
- `nextEvidenceCitationID`
- `evidenceFallbackID`
- `evidenceFallbackLabel`
- `evidenceTemplateLabel`
- `proposalNamespaceChain`
- `shortEvidenceID`

## 调用面

- `plans.go` 在 `GeneratePlan` 中调用 `generationEvidenceRefs`、`ensureCitationFootnotesInMarkdown` 和 `proposalNamespaceChain`。
- `service_test.go` 覆盖 `sourceEvidenceRefs`、`generationEvidenceRefs`、`ensureCitationFootnotesInMarkdown` 和 `proposalNamespaceChain`。
- 其它 evidence helper 都是内部链路。

## 关键路径

```text
GeneratePlan
-> generationEvidenceRefs
-> ensureCitationFootnotesInMarkdown
-> Revision / Proposal evidence metadata
```

```text
GeneratePlan
-> proposalNamespaceChain
-> Proposal patch_json namespace_chain
```

## 已知问题

- Evidence helper 与 Proposal markdown render helper 交错在 `service.go` 下半段，阅读时不容易区分“生成正文”与“记录证据”。
- Evidence helper 是一个浅显但完整的 Module，目前没有独立文件承载，locality 不够。

## 上下游影响

本轮只移动文件位置，同 package 可见性不变。Plan 生成、测试和 JSON helper 调用方式不变。
