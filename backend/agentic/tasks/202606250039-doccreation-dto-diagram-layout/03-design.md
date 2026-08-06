# 方案设计：集中 diagram asset DTO Module

## 候选方案

### 方案 A：只移动 response 类型

只从 `dto_responses.go` 拆出 diagram asset response 类型。

- 优点：改动最小。
- 缺点：request 和 mapper 仍分散，Locality 提升有限。

### 方案 B：移动完整 diagram asset 协议分组

新增 `dto_diagram.go`，集中：

- `SaveProposalDiagramAssetRequest`
- `ProposalDiagramBlockResponse`
- `DiagramAssetResponse`
- `DiagramAssetTagResponse`
- `DiagramAssetVersionResponse`
- `SaveProposalDiagramAssetResponse`
- `toDiagramAssetResponse`
- `toDiagramAssetVersionResponse`

### 方案 C：同时移动 diagram service 或 handler

把 handler / service 的 diagram asset 路径也跟 DTO 一起移动。

- 优点：更彻底。
- 缺点：本轮会扩大行为面，不符合小切片策略。

## 最终方案

采用方案 B。它把一个完整协议 Module 收敛到单文件，同时保持 handler、service、测试调用点不变。

## Module / Interface / Adapter 说明

- `dto_diagram.go` 是 diagram asset 协议 Module。
- Interface 是 request / response 类型和 mapper 函数名，以及 JSON tag 所表达的 contract。
- Implementation 是从 models 到 response 的字段映射、thumbnail URL 组装、JSON fallback。
- 本轮不涉及 Adapter；也不新增 seam。
- 预期 Leverage：调用者继续使用原符号，测试继续覆盖相同 Interface。
- 预期 Locality：diagram asset 协议变化集中在一个文件。

## 实施切片

1. 创建任务文档。
2. 新增 `dto_diagram.go` 并迁移 diagram asset request、response、mapper。
3. 从 `dto.go`、`dto_responses.go`、`dto_requests.go` 删除已迁移定义。
4. 运行 gofmt、符号分布检查、测试和构建。
5. 补齐验证与交付文档，提交并推送。

## 兼容性

- 包名不变，迁移的符号仍在 `doccreation` 包内。
- JSON tag 不变。
- Handler、service、测试不需要改调用点。

## 回滚方案

本切片为纯布局重构，可直接 revert commit。由于不改 schema、接口路径或数据语义，无数据回滚需求。

## 验证方案

- `gofmt -w pkg/api/doccreation/dto.go pkg/api/doccreation/dto_responses.go pkg/api/doccreation/dto_requests.go pkg/api/doccreation/dto_diagram.go`
- `rg -n "DiagramAsset|SaveProposalDiagramAsset|toDiagramAsset" pkg/api/doccreation/dto*.go pkg/api/doccreation/handler_proposals.go pkg/api/doccreation/proposal_diagrams.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`
