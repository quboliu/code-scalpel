# 02 现状分析

## 1. 当前实现位置

- `pkg/api/doccreation/agent_request.go`：`prepareDocAgentRequest` 直接读取 Plan、source projects、diagram IDs、target Document、current Revision 和 template。
- `pkg/api/doccreation/plan_generation_context.go`：Plan generation context 已集中 source projects、plan template 和 diagram refs。
- `pkg/api/doccreation/plan_proposal_draft.go`：Proposal draft 已复用 Plan generation context。
- `pkg/api/doccreation/agent_input.go`：把 `DocAgentRequest` 转为 agent input。

## 2. 当前调用链

1. `GeneratePlan`
2. `prepareDocAgentRequest`
3. `DocAgentRunner.RunDocCreation`
4. `generatePlanWithDB`
5. `preparePlanProposalDraftWithDB`
6. `buildDocumentChangeProposal`

## 3. 当前问题

- `prepareDocAgentRequest` 与 `preparePlanProposalDraftWithDB` 各自读取 Plan generation context。
- `prepareDocAgentRequest` 的 Interface 小，但 Implementation 直接知道所有上下文读取细节，Module 仍偏浅。
- template fallback 规则只在 request 路径中显式展开，后续改写作范式读取规则时容易漏改。

## 4. Depth / Locality 判断

- 删除一个 Doc Agent request context Module 后，复杂度会重新散回 `prepareDocAgentRequest`，因此它通过 deletion test。
- 新 Module 可以让 `prepareDocAgentRequest` 的 Interface 保持不变，同时把上下文读取 Implementation 集中，提升 Locality。
- 不需要 Adapter：当前没有第二种上下文读取后端，新增 Adapter 会是假想 seam。

## 5. 影响上下游

- 上游：`GeneratePlan` 调用不变。
- 下游：`DocAgentRunner`、`docAgentInput`、Proposal build 行为不变。
- 测试：`agent_request_test.go` 覆盖 input 与 template fallback；`service_generation_test.go` 覆盖 runner request、current Revision、trace。

## 6. 已知问题

- 前端构建既有 Node engine、npm audit、Next lint warning，本切片不处理。
- 本切片不触碰外部 HTTP Interface 或 schema。
