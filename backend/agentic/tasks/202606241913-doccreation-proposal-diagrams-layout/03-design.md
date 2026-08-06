# 方案设计

## 候选方案

### 方案 A：只移动 `SaveProposalDiagramAsset`

优点是改动最小。缺点是方法依赖的图表资产接口和请求类型仍留在 `service.go` 顶部，切片不完整，后续维护者仍需要在两个文件间跳转。

### 方案 B：移动 Proposal 图表资产完整切片

把 `DiagramAssetTagInput`、`CreateDiagramAssetRequest`、`CreateDiagramAssetVersionRequest`、`DiagramAssetPublisher`、`proposalDiagramBlock`、`extractProposalDiagramBlocks`、`diagramAssetTags` 和 `SaveProposalDiagramAsset` 一起移动到 `proposal_diagrams.go`。保留 `WithDiagramAssetPublisher` 在 `service.go`，因为它属于 Service 依赖注入族。

优点是 Proposal 图表保存的 interface 和 implementation 集中，locality 更好。缺点是需要调整 `service.go` imports。

### 方案 C：把所有 diagram reference/render helper 一并移动

可以进一步减少 `service.go`，但会同时触碰 Plan 生成、Proposal 渲染、markdown helper 和 evidence 链路，风险偏大，不符合本轮小切片目标。

## 最终方案

采用方案 B。

## 实施切片

1. 新增 `pkg/api/doccreation/proposal_diagrams.go`。
2. 从 `service.go` 移动图表资产请求类型、publisher interface、`proposalDiagramBlock`、block 解析、tag 清洗和 `SaveProposalDiagramAsset`。
3. 调整 `service.go` import，移除不再直接使用的 `time`。
4. `gofmt`。
5. 运行聚焦测试、相关包测试、server build 和 diff 检查。

## 变更点

- 新增文件：`pkg/api/doccreation/proposal_diagrams.go`
- 修改文件：`pkg/api/doccreation/service.go`
- 新增任务文档：`agentic/tasks/202606241913-doccreation-proposal-diagrams-layout/`

## 接口与数据结构变更

无外部接口变更。导出类型名称和方法签名保持不变，仅改变源文件归属。

## 兼容性

同 package 内文件移动不改变 Go 包对外 interface；handler、adapter 和测试代码无需改调用方式。

## 回滚方案

如测试或构建失败，直接把移动代码放回 `service.go`，删除新文件，并恢复 import。

## 验证方案

- `gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/proposal_diagrams.go`
- `rg` 检查目标函数和类型所在文件。
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- 删除可能生成的本地 `server` 二进制。
- `git diff --check`
