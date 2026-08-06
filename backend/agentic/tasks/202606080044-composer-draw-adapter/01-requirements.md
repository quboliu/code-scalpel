# 01 需求分析

## 背景

Composer Context Resolution 第一切片已新增 `pkg/composerctx`，第二切片已让 Cody / code-agent 的 `pkg/agent` Adapter 接入共享 Module。按已确认顺序，下一步迁移 Draw Adapter。Draw 的特殊点是成功解析每条 `@` 引用时要发 `agent.tool_use` inspector event，且 Draw system prompt 中的 `/` command skill prompt 当前由 `buildDrawSystemPrompt` 独立处理。

## 目标

1. 将 Draw 的结构化 `@` 引用解析接入 `pkg/composerctx`。
2. 保留 Draw Adapter 对 `resolve_reference` inspector event 的行为。
3. 保持 `resolveReferences` 返回文本形态稳定：codeset handle、inline block、空正文、预算省略、截断标记。
4. 删除 Draw 本地资源查询和预算截断 Implementation。

## 用户故事

- 作为 Draw 用户，我希望 `@` 引用行为保持稳定，同时和 Cody / code-agent 共享同一套可见性、版本和预算规则。
- 作为 Draw inspector 用户，我希望每条成功解析的引用仍能看到 `resolve_reference` tool_use 事件。
- 作为维护者，我希望 Draw 不再重复维护 Composer Context Resolution 的查询和预算逻辑。

## 非目标

- 本切片不迁移 Draw `/` command skill prompt；它仍由 `buildDrawSystemPrompt` 读取。
- 不迁移 Doc Workbench Adapter。
- 不修改前端 Draw Composer registry。
- 不新增数据库结构，不修改部署配置。

## 输入输出

- 输入：Draw `[]Reference`、`userID`、`context.Context`、`out chan<- ChatEvent`。
- 输出：旧的引用文本块，并对每条成功解析的引用发 `agent.tool_use` event。

## 验收

1. `pkg/api/drawchat` 的 `@` 解析通过 `pkg/composerctx` 完成。
2. inspector event 仍由 Draw Adapter 产生，event `name=resolve_reference`。
3. `go test ./pkg/composerctx ./pkg/api/drawchat` 通过。
4. 任务文档、验证记录、交付记录和命令记录完整。
