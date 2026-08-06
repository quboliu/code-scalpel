# 现状分析：diagram asset DTO 分布

## 当前实现位置

diagram asset 协议分组当前分散在三处：

- `dto_requests.go`：`SaveProposalDiagramAssetRequest`
- `dto_responses.go`：`ProposalDiagramBlockResponse`、`DiagramAssetResponse`、`DiagramAssetTagResponse`、`DiagramAssetVersionResponse`、`SaveProposalDiagramAssetResponse`
- `dto.go`：`toDiagramAssetResponse`、`toDiagramAssetVersionResponse`

相关调用点：

- `handler_proposals.go` 绑定 request 并组装 response。
- `proposal_diagrams.go` 消费 request。
- `dto_test.go` 覆盖 diagram asset mapper 的字段、thumbnail、JSON fallback。
- `service_diagram_assets_test.go` 覆盖保存 Proposal diagram asset 的服务路径。

## 关键路径

1. Handler 绑定 `SaveProposalDiagramAssetRequest`。
2. Service 从 proposal diagram block 生成 `DiagramSet` 和 `DiagramSetVersion`。
3. Handler 调用 `toProposalResponse`、`toDiagramAssetResponse`、`toDiagramAssetVersionResponse` 并返回 `SaveProposalDiagramAssetResponse`。

## 领域约束

`CONTEXT.md` 与 ADR 0013 已明确 DiagramSet 属于作品层资产，当前 owner/visibility 仍处在统一资产模型分期状态。图资产现状使用 `source_kind`、`published_version_no` / `PublishedVersionID` 等表达。本轮只移动 DTO 文件，不改变资产语义。

## 问题

- diagram asset 的 Interface 分布在三个 DTO 文件里，修改协议时查找成本高。
- `dto.go` 中 diagram mapper 使用 `fmt`，导致通用 mapper 文件为了单个协议分组保留额外依赖。
- `dto_responses.go` 的响应类型数量仍多，diagram asset 是可独立移动的自然分组。

## 结论

本轮适合新增 `dto_diagram.go`，把 diagram asset request、response 和 mapper 合并在同一协议 Module。该切片能提升 Locality，不新增 seam，不改变外部 Interface。
