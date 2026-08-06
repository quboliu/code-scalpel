# 02 现状分析

## 当前实现位置

- `pkg/api/drawchat/references.go`：Draw 本地 resolver Implementation，包含资源查询、预算截断、文本拼接、inspector event 和 command skill prompt 查询。
- `pkg/api/drawchat/service_unified.go`：`runUnified` 调用 `resolveReferences` 生成 `[已引用资源]` 文本；`buildDrawSystemPrompt` 调用 `loadCommandSkillPrompt` 注入 `/` command。
- `pkg/api/drawchat/references_test.go`：当前使用 sqlmock 测 resolver 细节、预算函数和 inspector event。
- `pkg/composerctx`：共享 Module 已覆盖核心解析语义。

## 关键路径

1. Draw 前端发送结构化 `references`。
2. `runUnified` 调用 `s.resolveReferences(ctx, userID, req.References, out)`。
3. 旧实现逐条查询资源、拼接文本，并对成功解析的 ref 发 `agent.tool_use`。
4. 结果文本被加入用户 query 的 `[已引用资源]` 段。

## 已知问题

1. Draw 仍重复维护 Composer Context Resolution 的 Implementation。
2. Draw 旧可见性更偏 owner-only，未集中继承 platform system/builtin 例外。
3. Draw 测试仍覆盖浅 resolver 细节；迁移后应保留 Adapter 行为测试，把核心语义交给 `pkg/composerctx`。

## 影响上下游

- 本切片影响 Draw unified chat path 的结构化 `@` 引用解析。
- `/` command skill prompt 仍在 Draw system prompt path，暂不变。
- 老 message mention token 解析 `resolveMentions` 不属于本切片。
