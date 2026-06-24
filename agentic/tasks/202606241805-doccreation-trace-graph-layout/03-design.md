# 方案设计

## 候选方案

### 方案 A：只移动到 `trace.go`

把 Proposal Trace Graph 的现有函数块移动到 `pkg/api/doccreation/trace.go`，函数名、可见性、调用方式保持不变。

优点：变更面最小，验证直接复用现有测试；提升文件 locality；不引入额外 seam。

缺点：仍然是 `doccreation` 包内函数，尚未形成更深的独立 module。

### 方案 B：引入 `TraceGraphService` interface

把 trace graph 抽为独立 interface 与 adapter，再由 `Service` 组合调用。

优点：未来可替换实现。

缺点：当前只有一个 adapter，按 deletion test 看会把同一复杂度搬到更多类型和构造参数里；interface 近似实现本身，是浅 module。本次不采用。

## 最终方案

采用方案 A。新增 `pkg/api/doccreation/trace.go`，移动以下函数：

- `Service.GetProposalTrace`
- `Service.traceGraphForProposal`
- `Service.persistTraceGraphForProposalWithDB`
- `synthesizeTraceGraph`
- `synthesizeTraceEdges`
- `eventTypeForTraceStep`
- `namespaceForTraceStep`
- `traceStepName`
- `traceStepOutputJSON`
- `normalizeTraceStatus`
- `traceJSONOrDefault`
- `traceJSONOrWrapped`
- `marshalTraceJSON`

`marshalTraceJSON` 虽是通用 JSON helper，但当前主要服务 trace 记录写入，并被同包 DLP / web search 复用；移动后仍保持包内可见，不改变调用。

## 实施切片

1. 创建任务文档并固定范围。
2. 新增 `trace.go`，放入完整 trace graph 函数块与所需 imports。
3. 从 `service.go` 删除相同函数块。
4. 运行 gofmt 与验证命令。
5. 补齐验证和交付文档，提交并推送。

## 接口 / 数据结构变更

无。

## 兼容性

- handler 调用的 `Service.GetProposalTrace` 不变。
- 包内调用 `persistTraceGraphForProposalWithDB` 不变。
- DLP / web search 对 `marshalTraceJSON` 的调用不变。
- 数据库读写表与字段不变。

## 回滚方案

如验证失败，可把 `trace.go` 中移动的函数块移回 `service.go`，删除 `trace.go`。由于没有接口和数据变更，回滚仅是文件布局回滚。

## 验证方案

- `gofmt` 格式化变更文件。
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
- 用 `rg` 确认 trace 主实现已位于 `trace.go`，而不是残留在 `service.go`。
