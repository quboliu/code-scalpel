# 现状分析

## 当前实现位置

- `pkg/api/doccreation/service.go`
  - import `diagramsetapi`。
  - `DiagramAssetPublisher` interface 使用 `diagramsetapi.CreateDiagramSetRequest` 和 `diagramsetapi.CreateDiagramSetVersionRequest`。
  - `SaveProposalDiagramAsset` 直接构造 diagramset request。
  - `diagramAssetTags` 返回 `[]diagramsetapi.DiagramTagInput`。
- `pkg/api/doccreation/service_test.go`
  - fake publisher 也依赖 diagramset request type。
  - 已覆盖 proposal diagram block 保存行为和 publisher 缺失错误。
- `pkg/api/doccreation/handler.go` / `dto.go`
  - 仍使用 diagramset response DTO 和 mapper，属于后续 HTTP 表面切片。
- `pkg/api/router.go`
  - 当前通过 `docCreationService.WithDiagramAssetPublisher(diagramSetService)` 直接注入真实 diagramset service。

## 关键路径

1. handler 解析 `SaveProposalDiagramAssetRequest`。
2. service 从 proposal preview markdown 中提取 diagram block。
3. service 准备 name、description、tags。
4. service 调用 `DiagramAssetPublisher.CreateAIGenerated` 创建 DiagramSet。
5. service 调用 `DiagramAssetPublisher.CreateVersion` 追加默认版本。
6. handler 用 diagramset response mapper 返回 HTTP 201。

## 已知问题

- service interface 泄露了 diagramset HTTP DTO，导致 doccreation 的测试 surface 绑定外部 module shape。
- tag 类型也来自 diagramset，doccreation 自己的默认标签规则没有独立 interface。
- router 直接注入 diagramset service，让真实 provider 细节进入 doccreation constructor seam。

## 上下游影响

- 上游：router service wiring。
- 下游：保存 Proposal 图资产的 HTTP endpoint。
- diagramset：真实 create/version 行为不变。

## 可保留点

- handler response 仍可暂时使用 diagramset DTO。
- `SaveProposalDiagramAsset` 返回 model 指针保持不变。
- `mapSpacePublishError` 和 SpacePublisher 依赖不在本切片处理。
