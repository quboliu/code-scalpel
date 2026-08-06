# 现状分析

## 当前实现位置

`pkg/api/doccreation/service.go` 当前仍包含：

- `DiagramAssetTagInput`
- `CreateDiagramAssetRequest`
- `CreateDiagramAssetVersionRequest`
- `DiagramAssetPublisher`
- `proposalDiagramBlock`
- `SaveProposalDiagramAsset`
- Proposal 查询和 Proposal 上下文解析 helper
- markdown/render/evidence/helper

`pkg/api/doccreation/diagram_asset_adapter.go` 已经作为 Diagram Set 的 adapter 存在，依赖 `DiagramAssetPublisher` 和 `CreateDiagramAssetRequest` 等类型。`handler.go` 的 `SaveProposalDiagramAsset` 入口调用 `Service.SaveProposalDiagramAsset`。

## 关键路径

HTTP handler:

```text
POST /doc-creation/proposals/:id/diagrams
-> Handler.SaveProposalDiagramAsset
-> Service.SaveProposalDiagramAsset
-> DiagramAssetPublisher.CreateAIGeneratedDiagram
-> DiagramAssetPublisher.CreateDiagramVersion
```

图表 block 解析路径：

```text
proposal.PreviewMarkdown
-> extractProposalDiagramBlocks
-> proposalDiagramBlock
-> SaveProposalDiagramAsset
```

## 调用链与耦合

- `SaveProposalDiagramAsset` 依赖 `findOwnedProposal`、`extractProposalDiagramBlocks`、`diagramAssetTags`、`truncateString`、`mustMarshalMap`。
- `diagram_asset_adapter.go` 依赖导出的 Diagram Asset 请求类型和接口。
- 测试 `service_test.go` 中的 fake publisher 也依赖这些导出类型。

## 已知问题

- `service.go` 顶部混有 Service 构造和 Diagram Asset 领域 adapter 接口，阅读者需要先跨过图表资产细节才能进入核心构造。
- Proposal 图表资产保存是完整垂直切片，但现在散在 `service.go` 与 `diagram_asset_adapter.go`，文件职责不够集中。

## 上下游影响

- 上游：handler 和测试应无感知。
- 下游：Diagram Set adapter 继续通过同 package 类型编译。
- 数据库和 HTTP contract 不应变化。
