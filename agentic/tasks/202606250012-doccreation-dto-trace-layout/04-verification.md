# 验证记录：拆出 trace DTO 文件

## 验证范围

本次为 Go package 内布局重构，重点验证：

- trace response 类型和 mapper 是否集中到 `dto_trace.go`。
- handler / service 调用是否继续引用同名类型和 mapper。
- trace service 测试是否通过。
- API / agent 相关回归和 server 构建是否通过。

## 实际验证结果

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| 符号分布 | `rg -n "DocCreationTraceSessionResponse\|DocCreationTraceStepResponse\|DocCreationTraceEventResponse\|DocCreationTraceEdgeResponse\|ProposalTraceResponse\|toTraceSessionResponse\|toTraceStepResponse\|toTraceEventResponse\|toTraceEdgeResponse" pkg/api/doccreation` | 通过，定义集中到 `dto_trace.go`，handler 仍按同名类型和 mapper 调用 |
| 文件尺寸 | `wc -l pkg/api/doccreation/dto.go pkg/api/doccreation/dto_responses.go pkg/api/doccreation/dto_trace.go pkg/api/doccreation/dto_requests.go` | 通过，`dto.go` 从 628 行降到 548 行，`dto_responses.go` 从 622 行降到 553 行 |
| 包测试 | `go test -count=1 ./pkg/api/doccreation` | 通过 |
| API / agent 回归 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 通过 |
| server 构建 | `go build ./cmd/server` | 通过 |
| 构建产物清理与空白检查 | `rm -f server && git diff --check` | 通过 |

## 结果解读

trace response 类型、mapper 行为和 JSON tag 均为原样移动。`service_trace_test.go` 随 `go test -count=1 ./pkg/api/doccreation` 通过，说明 proposal trace 的 session、steps、events、edges、evidence refs 返回路径保持。

## 未覆盖项

本次未跑前端验证，因为没有触碰前端、HTTP handler、请求响应结构字段或运行时交互。
