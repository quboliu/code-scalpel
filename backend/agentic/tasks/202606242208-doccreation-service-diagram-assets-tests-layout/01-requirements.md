# 需求分析

## 背景

`service_test.go` 已拆出 DLP、web、source、collaborator、Preset、Export to Space 等测试簇，但仍包含 Proposal diagram asset 相关服务测试。生产 implementation 已有 `proposal_diagrams.go` 与 `diagram_asset_adapter.go`，测试布局仍落在综合测试文件里。

## 目标

- 将 diagram asset 相关服务测试从 `service_test.go` 拆入 `service_diagram_assets_test.go`。
- 将仅服务这组测试的 `fakeDiagramAssetPublisher` 一并移动到新测试文件。
- 保持测试函数名、断言和业务语义不变。
- 继续降低 `service_test.go` 的体积和职责混杂度。

## 非目标

- 不修改 Proposal diagram asset implementation。
- 不调整 `DiagramAssetPublisher` Interface。
- 不修改 DiagramSet adapter、handler、DTO 或路由。
- 不处理 DiagramSet owner / visibility 大重构。

## 用户故事

作为维护者，我希望修改 Proposal 中 diagram block 保存为 DiagramSet 的逻辑时，可以直接打开 `service_diagram_assets_test.go` 找到对应服务级测试和 fake adapter。

作为后续重构执行者，我希望 Document 创作与 DiagramSet 资产之间的 adapter 测试更集中，减少在综合测试文件中搜索相关断言的成本。

## 输入输出

- 输入：
  - `fakeDiagramAssetPublisher`
  - `TestSaveProposalDiagramAssetUsesProposalDiagramBlock`
  - `TestToDiagramSetTagsPreservesDocCreationTags`
  - `TestSaveProposalDiagramAssetRequiresPublisher`
- 输出：新增 `pkg/api/doccreation/service_diagram_assets_test.go`。

## 影响范围

- `pkg/api/doccreation/service_test.go`
- `pkg/api/doccreation/service_diagram_assets_test.go`

## 约束

- 只移动测试与专用 fake adapter，不改 production Interface 或 implementation。
- 保留共享 `seedDocCreationProposalFixture` 在 `service_test.go`。
- 必须通过 `doccreation` 包测试、API/agent 回归测试、server 构建与 diff 空白检查。

## 风险

- 移动 `fakeDiagramAssetPublisher` 后如果遗漏 imports，会导致编译失败。
- 如果误移泛用 DiagramSet helper 测试，会扩大本切片范围。

## 验收标准

- `service_diagram_assets_test.go` 包含 `fakeDiagramAssetPublisher` 与上述 3 个测试。
- `service_test.go` 不再包含 diagram asset fake adapter 或这 3 个测试函数。
- 验证命令通过。
