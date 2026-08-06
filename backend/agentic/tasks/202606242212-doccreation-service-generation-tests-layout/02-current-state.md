# 现状分析

## 当前实现位置

Doc Agent generation production implementation 位于：

- `pkg/api/doccreation/agent_runner.go`：`DocAgentRunner` Interface 与 engine adapter
- `pkg/api/doccreation/plans.go`：`GeneratePlan` 与 runner 调用路径
- `pkg/api/doccreation/handler_plans.go`：`GeneratePlan` handler

测试当前仍位于 `pkg/api/doccreation/service_test.go`：

- `fakeDocAgentRunner`
- `TestGeneratePlanUsesDocAgentRunnerResult`
- `TestGeneratePlanStripsDocAgentConversationalPreamble`

## 关键路径

测试覆盖以下行为：

- `GeneratePlan` 使用 Doc Agent runner 结果生成 Proposal preview。
- Proposal 记录 agent session provenance。
- runner request 携带当前 Revision 与 replace_document operation。
- Proposal patch 标记 `doc_creation_agent` 与 `docCreationAgentSkillSlug`。
- 清理 Doc Agent 返回内容中的聊天式前置说明，保留最终 markdown 正文。

## 已知问题

`fakeDocAgentRunner` 只服务 generation 测试，却位于综合测试文件顶部。相关测试与 Proposal apply、trace、helper 测试混排，维护 Doc Agent seam 时 locality 不足。

## 影响上下游

本次只移动测试与专用 fake adapter。同 package 下仍可复用 `newDocCreationTestDB` 与内部类型 `markdownPatchDocument`。Go test 发现机制不受文件名变更影响。

## 架构判断

`service_generation_test.go` 不是新 seam。真实 seam 仍是 `DocAgentRunner` Interface，`fakeDocAgentRunner` 只是测试 adapter。把 fake adapter 与测试放在一起，可以提升 Doc Agent generation slice 的 locality。
