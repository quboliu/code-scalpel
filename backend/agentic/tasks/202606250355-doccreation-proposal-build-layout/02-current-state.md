# 现状分析

## 当前实现

`GeneratePlan` 的事务体当前负责四类事情：

1. 读取并验证 Plan、source project、template、diagram references。
2. 创建或查找目标 Document，设置 Plan 状态。
3. 构造 Proposal preview、patch JSON、evidence refs、status、summary 和 `DocumentChangeProposal`。
4. 持久化 Proposal、trace graph，并按需 auto apply。

第 3 类逻辑已经形成独立概念：Proposal 构造。它依赖 Plan / Document / CurrentRevision / template / sourceProjectIDs / diagramRefs / agentResult / userID，输出一个尚未落库的 `DocumentChangeProposal`。

## 现有测试

`service_generation_test.go` 已覆盖关键行为：

- `TestGeneratePlanUsesDocAgentRunnerResult`：agent preview、session id、generated_by、agent skill slug、trace graph。
- `TestGeneratePlanStripsDocAgentConversationalPreamble`：非 replace range 时清理聊天式前缀，并确保 markdown patch 使用清理后的内容。

这些测试可以证明抽取后的 Proposal 构造行为没有回归。

## 架构判断

从 Module Depth 看，Proposal 构造逻辑不是 pass-through。删除这个潜在 Module 会把 generated_by、agent session、evidence refs、diagram/citation 后处理、conflict 状态、base revision 等规则散在事务编排里。抽出内部 Module 后，调用方只需要一个小 Interface：输入上下文，获得未持久化 Proposal；复杂 Implementation 集中在一个文件，提高 Leverage 与 Locality。
