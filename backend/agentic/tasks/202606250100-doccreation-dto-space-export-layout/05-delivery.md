# 交付总结：拆出 Export to Space DTO 文件

## 变更说明

本次新增 `pkg/api/doccreation/dto_space_export.go`，把 Export to Space 协议 Module 从通用 DTO 文件中拆出，包括：

- `PublishDraftRequest`
- `PublishDraftResponse`
- `PublishedSpaceItemResponse`
- `PublishedSpaceRevisionResponse`
- `toPublishedSpaceItemResponse`
- `toPublishedSpaceRevisionResponse`

历史代码标识符 `PublishDraft*` 保持不变；文档语义继续按 `CONTEXT.md` 使用 **Export to Space**，避免与私有到公共的 **Publish** 混淆。

文件尺寸变化：

- `dto.go` 从 233 行降到 180 行。
- `dto_responses.go` 从 180 行降到 134 行。
- `dto_requests.go` 从 82 行降到 73 行。
- 新增 `dto_space_export.go` 115 行。

## 架构结论

本次没有新增外部 Interface，也没有新增 Adapter；只是把 Export to Space request、response 与 mapper 归并到同一协议 Module。这样能提升 Locality：维护 Document 归入 Codeset Space 的协议时，不再需要在三个通用 DTO 文件之间跳转。

本轮没有改变 `PublishDraftToSpace` 的历史代码标识符，也没有触碰 Market Publish、visibility 或统一资产模型语义。

## 验证结论

已通过：

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`

## 风险与后续

本轮为纯布局重构，行为风险低。剩余重构压力仍在 `doccreation`：

1. 拆出 Proposal / Plan / collaboration DTO。
2. 继续压 `dto.go` 的通用 mapper 聚合。
3. 审视 `distill.go` 的 LLM 调用与模板写入 Locality。

## 闭环状态

本切片已完成并通过验证。整体长期重构目标尚未完成，应继续按小任务推进。
