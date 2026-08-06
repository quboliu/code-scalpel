# 现状分析

## 当前实现位置

`service.go` 当前仍包含：

- `ListProposals`
- `findOwnedProposal`
- `findOwnedProposalWithDB`
- `sourceProjectIDsForProposalWithDB`
- `templateVersionIDForProposalWithDB`
- `diagramUsagesForProposalWithDB`

这些函数都直接围绕 Proposal 聚合，不属于 Service 构造或通用校验。

## 调用面

- `handler.go` 调用 `ListProposals`。
- `proposal_apply.go` 调用 `findOwnedProposal*`、`sourceProjectIDsForProposalWithDB`、`templateVersionIDForProposalWithDB`、`diagramUsagesForProposalWithDB`。
- `documents.go` 和 `trace.go` 调用 `findOwnedProposal`。
- `proposal_diagrams.go` 调用 `findOwnedProposal`。

## 关键路径

Proposal 列表：

```text
Handler.ListProposals
-> Service.ListProposals
-> findOwnedDocument
-> document_change_proposals by document_id desc
```

Proposal 应用上下文：

```text
ApplyProposal
-> findOwnedProposalWithDB
-> sourceProjectIDsForProposalWithDB
-> templateVersionIDForProposalWithDB
-> diagramUsagesForProposalWithDB
-> DocumentRevision provenance
```

## 已知问题

- Proposal 专属 helper 和 source/template/diagram 通用校验交错在 `service.go` 前段，阅读成本高。
- `service.go` 的 interface 不深：调用者必须知道大量实现细节分散在哪里，locality 不够。

## 上下游影响

本轮只移动文件位置，同 package 可见性不变。下游调用文件不需要修改。
