# 验证记录：拆出 web DTO 文件

## 验证范围

本次为 Go package 内布局重构，重点验证：

- web search / project discovery request、response 类型和 web mapper 是否集中到 `dto_web.go`。
- handler / service / tests 是否继续引用同名类型和 mapper。
- web search / project discovery 相关测试是否通过。
- API / agent 相关回归和 server 构建是否通过。

## 实际验证结果

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| 符号分布 | `rg -n "WebSearchPlanRequest\|DiscoverProjectsRequest\|DocWebSearchRunResponse\|DocWebSnapshotResponse\|WebSearchPlanResponse\|ProjectDiscoveryCandidateResponse\|DiscoverProjectsResponse\|toDocWebSearchRunResponse\|toDocWebSnapshotResponse\|toDocWebSnapshotResponses" pkg/api/doccreation` | 通过，定义集中到 `dto_web.go`，handler / service / tests 仍按同名类型和 mapper 调用 |
| 文件尺寸 | `wc -l pkg/api/doccreation/dto.go pkg/api/doccreation/dto_requests.go pkg/api/doccreation/dto_responses.go pkg/api/doccreation/dto_web.go pkg/api/doccreation/dto_dlp.go pkg/api/doccreation/dto_trace.go` | 通过，`dto.go` 从 493 行降到 438 行，`dto_responses.go` 从 509 行降到 450 行 |
| 包测试 | `go test -count=1 ./pkg/api/doccreation` | 通过 |
| API / agent 回归 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 通过 |
| server 构建 | `go build ./cmd/server` | 通过 |
| 构建产物清理与空白检查 | `rm -f server && git diff --check` | 通过 |

## 结果解读

web search / project discovery request、response 类型、web mapper 行为和 JSON tag 均为原样移动。`service_web_test.go` 随 `go test -count=1 ./pkg/api/doccreation` 通过，说明 web search 脱敏、snapshot 持久化、project discovery 可见性与 public HTTP URL 校验行为保持。

## 未覆盖项

本次未跑前端验证，因为没有触碰前端、HTTP handler、请求响应结构字段或运行时交互。
