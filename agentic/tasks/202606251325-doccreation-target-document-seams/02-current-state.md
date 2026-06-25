# 02 现状分析

## 文档信息

- Task ID: 202606251325-doccreation-target-document-seams
- 需求标题: 明确 Plan target Document 的只读与持久化 Seam
- 日期: 2026-06-25
- 负责人: Codex

## 1. 当前实现位置

- `pkg/api/doccreation/agent_request.go`
  - `prepareDocAgentRequestDocumentWithDB` 用于构造 Doc Agent request 的 Document 上下文。
  - Plan 无 target 时返回 transient Document，不写库。
- `pkg/api/doccreation/plan_target_document.go`
  - `preparePlanTargetDocumentWithDB` 用于 GeneratePlan 事务路径。
  - Plan 无 target 时创建 Document 和初始 Revision，并更新 Plan target/status。
- `pkg/api/doccreation/plan_proposal_draft.go`
  - 调用 `preparePlanTargetDocumentWithDB` 后构造 Proposal。
- `pkg/api/doccreation/service_generation_test.go`
  - 已覆盖 GeneratePlan 无 target 时创建 Document。
- `pkg/api/doccreation/agent_request_test.go`
  - 已覆盖 agent request 无 target 时返回 temporary Document，但未断言数据库无写入。

## 2. 关键路径

### 2.1 只读预览路径

1. `prepareDocAgentRequest`
2. `prepareDocAgentRequestContextWithDB`
3. `prepareDocAgentRequestDocumentWithDB`
4. 返回 transient 或 existing Document 给 Doc Agent

### 2.2 持久化路径

1. `GeneratePlan`
2. `generatePlanWithDB`
3. `preparePlanProposalDraftWithDB`
4. `preparePlanTargetDocumentWithDB`
5. 创建或读取 target Document
6. 更新 Plan status 为 executed

## 3. 已知问题

- 两个 Module 都用 `prepare` 命名，Interface 不表达是否写库。
- 只读路径 Implementation 住在 `agent_request.go`，target Document 规则没有集中。
- 维护者需要跨文件读 Implementation 才能确认 side effect。

## 4. Depth / Locality 评估

- 当前 target Document Module 偏浅：调用方必须知道无 target 时某个 prepare 会写库、另一个 prepare 不写库。
- 删除测试下，读写差异不会消失，而会散落在 agent request、Proposal draft 和 tests 中。
- 更深的 Interface 应把读写差异编码在 Module 名称和返回结构上，提高 Leverage 与 Locality。

## 5. 上下游影响

- 上游: Plan create/update 仍负责设置 `TargetDocumentID`。
- 下游: Doc Agent request 和 Proposal build 继续消费 `Document` + `CurrentRevision`。
- 权限: existing target 仍走 owner-scoped Document 查询。

## 6. 结论

应新增一个 target Document 上下文结构，并用两个明确的私有 Interface 分别表达只读预览和事务内持久化。
