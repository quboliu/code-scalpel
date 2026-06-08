# 03 方案设计

## 候选方案对比

1. **保留旧 resolver，只新增一层调用 composerctx 的旁路**
   - 优点：短期改动少。
   - 缺点：两个 Implementation 并存，Locality 继续分散，Deletion test 失败。
   - 结论：不采用。

2. **直接让 `pkg/agent` 暴露 `composerctx.Result` 给上层**
   - 优点：结构化程度最高。
   - 缺点：`RunAskWithContext` 和历史展示链路目前消费字符串；本切片会扩大影响面。
   - 结论：不采用。

3. **`pkg/agent` 作为 Adapter，调用共享 Module 后渲染旧字符串形态**
   - 优点：共享 Module 成为解析真源，`pkg/agent` 只负责 surface 形态；外部行为稳定，后续可继续删浅测试。
   - 缺点：本切片仍保留字符串渲染格式，尚未把 agent loop 改成消费结构化上下文。
   - 结论：采用。

## 最终方案

`pkg/agent/references.go` 改为：

1. `Reference` 与 `CommandInvocation` 作为 `composerctx` 类型别名，保持 API JSON 契约。
2. `composeAskQuery` 调用 `composerctx.NewResolver(db).Resolve(userID, refs, command)`。
3. 新增 Adapter 渲染函数，把 `Result.Command` 渲染为命令块，把 `Result.Handles` 与 `Result.InlineBlocks` 渲染为旧引用块。
4. `displayTextAndMetadataFromComposedQuery` 保持现状，继续从组合 query 中提取可读 metadata。
5. 删除 `pkg/agent` 内资源查询、预算截断和 command skill prompt 查询 Implementation。

## 测试调整

- 保留 Adapter 行为测试：无注入原样返回、命令 + codeset handle 注入、inline/empty/omitted block 渲染、display metadata。
- 旧核心解析语义测试不再在 `pkg/agent` 重复；这些已由 `pkg/composerctx` Module Interface 测试覆盖。

## 兼容性与回滚

- 输入输出 JSON 字段不变。
- query 文本块 marker 不变：`【本轮命令指引（/`、`【本轮引用的资源（@）】`、`【用户问题】`。
- 如需回滚，可恢复 `pkg/agent/references.go` 的旧 resolver Implementation；`pkg/composerctx` 保持独立不影响旧路径。

## 验证方案

- `go test ./pkg/composerctx ./pkg/agent`
- `git diff --check`
