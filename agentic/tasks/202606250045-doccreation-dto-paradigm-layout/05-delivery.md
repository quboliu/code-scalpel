# 交付总结：拆出写作范式 DTO 文件

## 变更说明

本次新增 `pkg/api/doccreation/dto_paradigm.go`，把 template / 写作范式协议 Module 从通用 DTO 文件中拆出，包括：

- `CreateTemplateFromDraftRequest`
- `DistillParadigmRequest`
- `ParadigmTurnRequest`
- `CreateParadigmRequest`
- `CreateParadigmVersionRequest`
- `SetParadigmDefaultVersionRequest`
- template / paradigm response 类型
- `toDocumentTemplateResponse`
- `toTemplateVersionResponse`
- `toDistillParadigmResponse`

`templateVersionRecord` 保留在 `dto.go`，因为它被 Plan 生成、references、evidence、proposal render 等内部流程共享，不是纯 DTO 类型。

文件尺寸变化：

- `dto.go` 从 364 行降到 300 行。
- `dto_responses.go` 从 390 行降到 248 行。
- `dto_requests.go` 从 149 行降到 105 行。
- 新增 `dto_paradigm.go` 254 行。

## 架构结论

本次没有新增外部 Interface，也没有新增 Adapter；只是把写作范式 request、response 与 mapper 归并到同一协议 Module。这样能提升 Locality：维护 template / paradigm 协议时不再需要在三个通用 DTO 文件之间跳转，`dto_responses.go` 也不再直接依赖 `pkg/paradigm`。

本轮没有触碰 ADR 0013 中的 owner / visibility / fork / reference / publish 语义。统一资产模型仍是后续 P 级重构。

## 验证结论

已通过：

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`

## 风险与后续

本轮为纯布局重构，行为风险低。剩余重构压力仍在 `doccreation`：

1. 继续压 `dto.go` 中 Document / Proposal / Plan / collaboration mapper 聚合。
2. 审视 `distill.go` 的 LLM 调用与模板写入 Locality。
3. 后续再进入更深层的 Module / Interface 重塑。

## 闭环状态

本切片已完成并通过验证。整体长期重构目标尚未完成，应继续按小任务推进。
