# 现状分析

## 当前实现位置

- `pkg/api/graph/unified_qa_panels.go`
  - import `neo4jclient "pkg/graph/neo4j"`
  - `observeStepComplete` 同时处理 `[]query.EntitySummary` 和多种 `[]neo4jclient.*` typed result。
  - `addPackageSummaries`、`addCallerInfos`、`addImplementorInfos`、`addInterfaceInfos` 参数均为 Neo4j DTO。
- `pkg/api/graph/unified_qa_panels_test.go`
  - 多个测试夹具仍构造 `neo4jclient.EntitySummary` / `PackageSummary` / `CallerInfo`。

## 关键路径

```text
agent graph tool
  -> query.NavigationReader / query.CallGraphReader / query.EntityRelationReader
  -> StepCompleteData.Result
  -> qaPanels.observeStepComplete
  -> retrieval / graph / pipeline SSE events
```

## 证据

- `pkg/agent/tools/list_packages.go` 的 `Execute` 返回 `query.NavigationReader.ListPackages` 结果。
- `pkg/agent/tools/calls.go` 的 `Execute` 返回 `query.CallGraphReader.Callers/Callees` 结果。
- `pkg/agent/tools/types.go` 的 implementation/interface tools 返回 `query.EntityRelationReader` 结果。
- 对应 tools 测试已断言返回 `[]query.PackageSummary`、`[]query.CallerInfo`、`[]query.ImplementorInfo`、`[]query.InterfaceInfo`。

## 已知问题

- QA panel accumulator 是浅 Module：外层 API panel interface 已经可使用 query DTO，但 implementation 仍知道 Neo4j DTO。
- 同一 entity summary 逻辑存在 `addEntitySummaries` 和 `addQueryEntitySummaries` 两份近重复实现。
- 测试注释仍把 Neo4j typed result 当当前契约。

## 影响上下游

- 上游 agent tools 已经是 query DTO，本切片与上游一致。
- 下游 SSE event JSON shape 不变。
- Cypher row parser 仍会识别 Neo4j driver serialized map shape，属于 raw query result 解析，不在本 DTO ownership 收口范围。
