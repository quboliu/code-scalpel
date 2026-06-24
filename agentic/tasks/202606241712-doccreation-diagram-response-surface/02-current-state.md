# 现状分析

## 当前实现位置

- `pkg/api/doccreation/handler.go`
  - import `diagramsetapi`
  - `SaveProposalDiagramAsset` handler 里直接调用 `diagramsetapi.ToDiagramResponse` 与 `diagramsetapi.ToVersionResponse`
- `pkg/api/doccreation/dto.go`
  - import `diagramsetapi`
  - `SaveProposalDiagramAssetResponse` 字段类型为 `diagramsetapi.DiagramSetResponse` 与 `diagramsetapi.DiagramSetVersionResponse`
- `pkg/api/doccreation/diagram_asset_adapter.go`
  - 合理保留对 `diagramset` write module 的 adapter 依赖

## 关键路径

1. 前端调用 `POST /doc-creation/proposals/:id/diagrams`。
2. handler 调用 `Service.SaveProposalDiagramAsset`。
3. service 通过 `DiagramAssetPublisher` 创建 DiagramSet 与版本。
4. handler 把 model 转成 response 并返回。

## 已知问题

保存图表资产的写入 seam 已收口，但 HTTP response seam 仍是浅 interface：

- `doccreation` caller 必须知道 `diagramset` 的 Go response DTO。
- `doccreation` handler 测试如果要断言 response 形状，实际跨到另一个 module 的 mapper。
- 删除 `diagramset` response DTO 后，复杂度会重新散落到 `doccreation` handler，这说明当前 response mapper 应该由 `doccreation` 自己拥有。

## 上下游影响

- 上游：`diagramset` 的 model 与 service 行为不变。
- 下游：前端使用 JSON 字段，不依赖 Go 类型；只要 JSON tag 和字段值不变，下游无感。
- 剩余依赖：`doccreation` 仍有 `doccollection` 与 `space` response DTO 依赖，后续单独切片处理。
