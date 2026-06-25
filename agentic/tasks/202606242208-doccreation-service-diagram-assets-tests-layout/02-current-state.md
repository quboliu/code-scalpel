# 现状分析

## 当前实现位置

Diagram asset production implementation 位于：

- `pkg/api/doccreation/proposal_diagrams.go`：`SaveProposalDiagramAsset`、diagram block 解析、tag 归一
- `pkg/api/doccreation/diagram_asset_adapter.go`：Doc Creation 到 DiagramSet 写入的 adapter
- `pkg/api/doccreation/handler_proposals.go`：`SaveProposalDiagramAsset`
- `pkg/api/doccreation/service.go`：`DiagramAssetPublisher` Interface 注入点

测试当前仍位于 `pkg/api/doccreation/service_test.go`：

- `fakeDiagramAssetPublisher`
- `TestSaveProposalDiagramAssetUsesProposalDiagramBlock`
- `TestToDiagramSetTagsPreservesDocCreationTags`
- `TestSaveProposalDiagramAssetRequiresPublisher`

## 关键路径

测试覆盖以下行为：

- 从 Proposal preview 中提取 fenced diagram block，并保存为 AI-generated DiagramSet。
- 保存时保留来源 diagram set id、engine、source、默认 tag 与用户 tag。
- `toDiagramSetTags` 保留 Doc Creation tag 权重。
- Diagram asset publisher 不存在时 fail-closed 返回 `ErrDiagramAssetUnavailable`。

## 已知问题

`service_test.go` 同时承载 Proposal apply、generation、trace、helper 等测试。Diagram asset 的 fake adapter 和测试散在综合文件顶部与尾段，维护这条 adapter slice 时 locality 不足。

## 影响上下游

本次只移动测试与专用 fake adapter。同 package 下仍可复用 `newDocCreationTestDB` 与 `seedDocCreationProposalFixture`。Go test 发现机制不受文件名变更影响。

## 架构判断

`service_diagram_assets_test.go` 不是新 seam。真实 seam 仍是 `DiagramAssetPublisher` Interface，`fakeDiagramAssetPublisher` 只是测试 adapter。把 fake adapter 与测试放在一起，可以提升 DiagramSet 资产保存 slice 的 locality。
