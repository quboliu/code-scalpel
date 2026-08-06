# 方案设计

## 候选方案

### 方案 A：复制完整 response DTO 与 mapper 到 `doccreation`

优点：`doccreation` handler/dto 立即脱离 `diagramset` response Go 类型，locality 最好。

缺点：存在字段重复；未来若要让两个 route 完全同形，需要用测试守住。

### 方案 B：使用 type alias 包装 `diagramset` response DTO

优点：改动最小。

缺点：Go interface 仍依赖 `diagramset`，没有真正加深 module。

## 最终方案

采用方案 A，但仅限保存 Proposal 图表资产 response 所需的 JSON 形状。

新增 doccreation-local response 类型：

- `DiagramAssetResponse`
- `DiagramAssetTagResponse`
- `DiagramAssetVersionResponse`

新增 mapper：

- `toDiagramAssetResponse(*models.DiagramSet) DiagramAssetResponse`
- `toDiagramAssetVersionResponse(models.DiagramSetVersion) DiagramAssetVersionResponse`

handler 使用本地 mapper：

```go
c.JSON(http.StatusCreated, SaveProposalDiagramAssetResponse{
    Proposal:          toProposalResponse(proposal),
    DiagramSet:        toDiagramAssetResponse(diagram),
    DiagramSetVersion: toDiagramAssetVersionResponse(*version),
    DiagramBlock:      ProposalDiagramBlockResponse(block),
})
```

## 实施切片

1. 在 `dto.go` 定义本地 response DTO 与 mapper。
2. 修改 `SaveProposalDiagramAssetResponse` 字段类型。
3. 修改 handler，移除 `diagramsetapi` import。
4. 补 mapper 单元测试，覆盖 tag、thumbnail URL、published version、version JSON fallback、created_by。
5. 跑局部与宽回归。

## 接口与数据结构变更

- Go 内部 DTO 类型变化。
- HTTP JSON 不变。
- 数据库 schema 不变。

## 兼容性

- `diagram_set` 字段继续包含原有字段与 JSON tag。
- `diagram_set_version` 字段继续包含原有字段与 JSON tag。
- 前端 `DocCreationSaveDiagramAssetResponse` 无需修改。

## 回滚方案

- `SaveProposalDiagramAssetResponse` 字段类型改回 `diagramsetapi` response。
- handler 改回调用 `diagramsetapi.ToDiagramResponse` / `ToVersionResponse`。
- 删除本地 mapper 与 mapper 测试。

## 验证方案

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
- `rg` 确认 `handler.go` 不再 import diagramset response mapper。
