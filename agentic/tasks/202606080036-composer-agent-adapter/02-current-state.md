# 02 现状分析

## 当前实现位置

- `pkg/composerctx`：已完成共享 Composer Context Resolution Module 和 SQLite/GORM Interface 测试。
- `pkg/agent/references.go`：仍保留 Cody / code-agent 本地 resolver Implementation，包含资源查询、可见性校验、预算截断、command skill prompt 查询和 query 组合。
- `pkg/agent/engine.go`：`RunAskWithContext` 与 `RunAdvisorChatWithContext` 调用 `composeAskQuery`。
- `pkg/agent/conversation_store.go`：通过 `displayTextAndMetadataFromComposedQuery` 把组合 query 投影回可读消息和 metadata。
- `pkg/agent/references_test.go`：当前大量测试直接打旧 resolver 的私有函数，属于迁移后应收窄的浅测试面。

## 关键路径

1. API handler 传入 `[]agent.Reference` 和 `*agent.CommandInvocation`。
2. `RunAskWithContext` / `RunAdvisorChatWithContext` 调用 `composeAskQuery`。
3. `composeAskQuery` 当前分别调用 `loadCommandSkillPrompt` 和 `resolveReferenceContext`，各自查库。
4. 组合后的 query 被 agent loop 使用；存储展示时由 `displayTextAndMetadataFromComposedQuery` 去掉水合上下文，保留 metadata。

## 已知问题

1. `pkg/agent` 仍重复拥有 Composer Context Resolution 的 Implementation，Deletion test 显示删除它会把复杂度转移到共享 Module；当前应删除重复逻辑。
2. `pkg/agent/references_test.go` 测了预算、资源查询和可见性等核心解析细节；这些现在应由 `pkg/composerctx` Interface 测试覆盖。
3. `pkg/agent` 仍需要保留 Adapter 行为测试，因为它负责 query 文本形态与 display metadata。

## 影响上下游

- 本切片只影响 Cody / code-agent / advisor 共用的 `pkg/agent` query 注入路径。
- Draw 与 Doc Workbench 不受影响。
- 前端负载类型保持 JSON 字段不变。
