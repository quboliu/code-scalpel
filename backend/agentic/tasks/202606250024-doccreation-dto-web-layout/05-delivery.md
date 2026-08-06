# 交付总结：拆出 web DTO 文件

## 变更说明

本次新增 `pkg/api/doccreation/dto_web.go`，把 web search / project discovery request、response 类型和 web mapper 从通用 DTO 文件中拆出，包括：

- `WebSearchPlanRequest`
- `DiscoverProjectsRequest`
- `DocWebSearchRunResponse`
- `DocWebSnapshotResponse`
- `WebSearchPlanResponse`
- `ProjectDiscoveryCandidateResponse`
- `DiscoverProjectsResponse`
- `toDocWebSearchRunResponse`
- `toDocWebSnapshotResponse`
- `toDocWebSnapshotResponses`

文件尺寸变化：

- `dto.go` 从 493 行降到 438 行。
- `dto_responses.go` 从 509 行降到 450 行。
- `dto_requests.go` 从 168 行降到 156 行。

## 架构结论

本次没有新增外部 Interface，也没有改变 JSON contract；只是把 web search / project discovery 协议 Module 的 request、response 和 web mapper 集中到一个文件。这样能提升 Locality：维护 web search 输出和 project discovery 响应时不再需要在通用 DTO 聚合文件中跨业务组搜索。

`toProjectDiscoveryCandidateResponses` 保留在 `project_discovery.go`，因为它贴近 `ProjectDiscoveryCandidate` 内部结构和 discovery Implementation。

## 验证结论

已通过：

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`

## 风险与后续

本次是纯布局重构，行为风险低。下一步建议继续按同一模式处理 DTO 中剩余成组热点：

1. 拆出 diagram asset DTO 类型与 mapper。
2. 拆出 template / paradigm DTO 类型与 mapper。
3. 审视 `web_search.go` 的 Adapter 与业务编排布局。

## 闭环状态

本切片已完成并通过验证。整体长期重构目标尚未完成，应继续按小任务推进。
