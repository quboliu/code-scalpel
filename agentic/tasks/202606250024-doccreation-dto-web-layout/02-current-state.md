# 现状分析：web DTO 布局

## 当前实现位置

`pkg/api/doccreation/dto_requests.go` 当前包含 web / project discovery request：

- `WebSearchPlanRequest`
- `DiscoverProjectsRequest`

`pkg/api/doccreation/dto_responses.go` 当前包含 web / project discovery response：

- `DocWebSearchRunResponse`
- `DocWebSnapshotResponse`
- `WebSearchPlanResponse`
- `ProjectDiscoveryCandidateResponse`
- `DiscoverProjectsResponse`

`pkg/api/doccreation/dto.go` 当前包含 web mapper：

- `toDocWebSearchRunResponse`
- `toDocWebSnapshotResponse`
- `toDocWebSnapshotResponses`

`toProjectDiscoveryCandidateResponses` 当前位于 `project_discovery.go`，贴近 `ProjectDiscoveryCandidate` 内部结构，本轮不移动。

## 领域约束

web search 通过 plan 的 web policy 控制外部检索，并对 query 做 DLP 脱敏；snapshot fetch 必须校验 public HTTP URL。project discovery 只能返回用户自有项目和允许包含的 public 项目，不能泄漏其他用户 private project。

## 关键路径

Handler 绑定 `WebSearchPlanRequest` / `DiscoverProjectsRequest` 后调用 service。`RunPlanWebSearch` 返回 run 和 snapshots，由 web mapper 组装 `WebSearchPlanResponse`。`DiscoverPlanProjects` 返回 plan 和 candidates，由 project discovery mapper 组装 `DiscoverProjectsResponse`。

## 已有测试

`pkg/api/doccreation/service_web_test.go` 已覆盖：

- web search query 脱敏并持久化 snapshots。
- web policy off 时拒绝搜索。
- project discovery 返回可解释候选且不泄漏其他用户 private project。
- public HTTP URL 校验拒绝私有目标。

这些测试能兜住本次纯移动的编译和关键行为。

## 当前问题

从 Module 角度看，DTO 文件的 Interface 是 package 内类型和 mapper，但 Implementation 过度聚合。web search / project discovery 类型和 mapper 分散在三份通用 DTO 文件中，维护者调整 web 输出时需要跨文件搜索。拆出后能提升 Locality，同时不改变外部 JSON contract。

## 上下游影响

本次只改变 package 内文件布局，不改变 HTTP handler、请求响应结构、数据库结构、web search / project discovery 业务流程或安全校验。上下游行为应保持不变。
