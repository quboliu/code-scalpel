# 现状分析

## 当前实现

`pkg/api/doccreation/plans_generation.go` 当前同时包含两类 Implementation：

- `prepareDocAgentRequest`：读取 Plan、验证 source project、验证 diagram set、查找或构造 Document、选择模板版本，最后构造 `DocAgentRequest`。
- `GeneratePlan`：可选调用 Doc Agent，进入事务，创建或查找 Document，渲染 Proposal preview，构造 patch JSON，持久化 Proposal，并按需自动应用。

两者虽然都服务于 Plan 执行，但知识重心不同。`prepareDocAgentRequest` 的主要 Interface 面向 `DocAgentRunner.RunDocCreation(ctx, DocAgentRequest)`；`GeneratePlan` 的主要职责是 Plan → Proposal / Revision 的事务闭环。

## 调用点

`prepareDocAgentRequest` 只有一个调用点：

```go
req, err := s.prepareDocAgentRequest(userID, planID)
agentResult, err = s.docAgentRunner.RunDocCreation(ctx, *req)
```

该调用点位于 `GeneratePlan` 的 agent runner 分支。

## 测试现状

`pkg/api/doccreation/agent_request_test.go` 已覆盖 `prepareDocAgentRequest` 在 Plan 无模板但 Document 绑定模板时的行为：

- 能从 `Document.BoundTemplateVersionID` 加载模板版本。
- 能保留 paradigm 字段和 schema version。

这条测试正好适合作为本轮移动函数的行为保护。

## 架构判断

从 Module Depth 看，`prepareDocAgentRequest` 不是 pass-through：删除它会把 Plan 查询、权限验证、模板回退、Document 构造等 Implementation 重新散回 `GeneratePlan` 或 agent runner 调用点。它值得保留为一个内部 Module；更好的 Locality 是把它放到 `agent_request.go`，而不是藏在 `plans_generation.go` 顶部。
