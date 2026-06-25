# 交付总结：拆出 diagram asset DTO 文件

## 变更说明

本次新增 `pkg/api/doccreation/dto_diagram.go`，把 diagram asset 协议 Module 从通用 DTO 文件中拆出，包括：

- `SaveProposalDiagramAssetRequest`
- `ProposalDiagramBlockResponse`
- `DiagramAssetResponse`
- `DiagramAssetTagResponse`
- `DiagramAssetVersionResponse`
- `SaveProposalDiagramAssetResponse`
- `toDiagramAssetResponse`
- `toDiagramAssetVersionResponse`

文件尺寸变化：

- `dto.go` 从 438 行降到 364 行。
- `dto_responses.go` 从 450 行降到 390 行。
- `dto_requests.go` 从 156 行降到 149 行。
- 新增 `dto_diagram.go` 148 行。

## 架构结论

本次没有新增外部 Interface，也没有新增 Adapter；只是把 diagram asset request、response 与 mapper 归并到同一协议 Module。这样能提升 Locality：维护 `SaveProposalDiagramAsset` 返回结构、DiagramSet 响应字段、version JSON fallback 或 thumbnail URL 时，入口集中在一个文件。

本轮没有触碰 ADR 0013 中的 owner / visibility / fork / publish 语义。DiagramSet 仍按现有模型工作，统一资产模型的 Phase 3+ 仍是后续 P 级重构。

## 验证结论

已通过：

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`

## 风险与后续

本轮为纯布局重构，行为风险低。剩余重构压力仍在 `doccreation`：

1. 继续拆 `dto.go` / `dto_responses.go` 中的 template / paradigm DTO。
2. 审视 `distill.go` 的 LLM 调用与模板写入 Locality。
3. 后续再进入更深层的 Module / Interface 重塑。

## 闭环状态

本切片已完成并通过验证。整体长期重构目标尚未完成，应继续按小任务推进。
