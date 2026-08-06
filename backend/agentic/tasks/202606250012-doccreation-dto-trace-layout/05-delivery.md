# 交付总结：拆出 trace DTO 文件

## 变更说明

本次新增 `pkg/api/doccreation/dto_trace.go`，把 trace response 类型和 mapper 从通用 DTO 文件中拆出，包括：

- `DocCreationTraceSessionResponse`
- `DocCreationTraceStepResponse`
- `DocCreationTraceEventResponse`
- `DocCreationTraceEdgeResponse`
- `ProposalTraceResponse`
- `toTraceSessionResponse`
- `toTraceStepResponse`
- `toTraceEventResponse`
- `toTraceEdgeResponse`

`dto.go` 从 628 行降到 548 行；`dto_responses.go` 从 622 行降到 553 行。

## 架构结论

本次没有新增外部 Interface，也没有改变 JSON contract；只是把 trace 协议 Module 的类型和 mapper 集中到一个文件。这样能提升 Locality：维护 trace 输出时不再需要在通用 DTO 聚合文件中跨业务组搜索。

## 验证结论

已通过：

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`

## 风险与后续

本次是纯布局重构，行为风险低。下一步建议继续按同一模式处理 DTO 中剩余成组热点：

1. 拆出 DLP DTO 类型与 mapper。
2. 拆出 web search DTO 类型与 mapper。
3. 拆出 diagram asset DTO 类型与 mapper。

## 闭环状态

本切片已完成并通过验证。整体长期重构目标尚未完成，应继续按小任务推进。
