# 方案设计

## 候选方案

### 方案 A：只新增 adapter，但 interface 仍用 diagramset request type

优点：改动少。

缺点：doccreation service 仍 import diagramset DTO，interface 不够深。

### 方案 B：doccreation 拥有自己的 diagram asset request，adapter 负责转换

优点：service interface 表达 Doc Workbench 真正需要的能力；diagramset DTO 只在 adapter 内出现；fake publisher 测试更聚焦。

缺点：需要新增 request/tag 类型，并维护字段映射。

## 最终方案

采用方案 B。

新增 doccreation 内部类型：

- `DiagramAssetTagInput`
- `CreateDiagramAssetRequest`
- `CreateDiagramAssetVersionRequest`

修改 `DiagramAssetPublisher`：

```go
type DiagramAssetPublisher interface {
    CreateAIGeneratedDiagram(req CreateDiagramAssetRequest, userID uuid.UUID) (*models.DiagramSet, error)
    CreateDiagramVersion(userID, diagramSetID uuid.UUID, req CreateDiagramAssetVersionRequest) (*models.DiagramSetVersion, error)
}
```

新增 adapter：

- `NewDiagramSetAssetPublisher(*diagramset.Service) DiagramAssetPublisher`

adapter 把 doccreation request 转成 diagramset request。

## 实施切片

1. 修改 `DiagramAssetPublisher` interface 和 request/tag 类型。
2. 修改 `SaveProposalDiagramAsset` 和 `diagramAssetTags` 使用内部类型。
3. 新增 `diagram_asset_adapter.go`，集中 import diagramset package。
4. 修改 router：`WithDiagramAssetPublisher(doccreationapi.NewDiagramSetAssetPublisher(diagramSetService))`。
5. 修改 service fake publisher 和测试断言。
6. 运行局部/宽回归。

## 接口与数据结构变更

- Go 内部 interface 变化。
- HTTP route、request body、response JSON 不变。
- 数据库 schema 不变。

## 兼容性

- 真实运行仍使用 diagramset service 创建 DiagramSet 和 version。
- handler response 仍使用 diagramset mapper，避免一次改动过大。

## 回滚方案

- 删除 adapter 和内部 request 类型。
- `DiagramAssetPublisher` 改回 diagramset request type。
- router 改回直接注入 diagramSetService。

## 验证方案

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
- 用 `rg` 确认 `pkg/api/doccreation/service.go` 不再 import diagramset。
