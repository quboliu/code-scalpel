# 03 方案设计

## 候选方案对比

1. **保留旧 resolver，仅新增 builtin/system 兼容**
   - 优点：局部改动少。
   - 缺点：继续复制 Composer Context Resolution 规则，Locality 不改善。
   - 结论：不采用。

2. **Draw 直接复用 `pkg/agent` Adapter 渲染**
   - 优点：少写一份文本渲染。
   - 缺点：Draw 的 inspector event 是 surface 特有行为；跨包复用会让 Adapter Seam 混乱。
   - 结论：不采用。

3. **Draw 自己作为 Adapter，调用 `pkg/composerctx` 后渲染文本和 inspector event**
   - 优点：解析语义集中在共享 Module，Draw 只保留 surface 特有行为。
   - 缺点：文本渲染与 `pkg/agent` 仍有少量重复，后续可视需要抽出更小的 prompt renderer。
   - 结论：采用。

## 最终方案

`pkg/api/drawchat/references.go` 改为：

1. 将 Draw `Reference` 转换为 `composerctx.Reference`。
2. 调用 `composerctx.NewResolver(s.db).Resolve(userID, refs, nil)` 解析 `@` 引用。
3. Draw Adapter 按原格式渲染 `Result.Handles` 和 `Result.InlineBlocks`。
4. Draw Adapter 根据成功解析的 handle / inline block 对应原始 ref，发 `agent.tool_use` event。
5. 保留 `loadCommandSkillPrompt`，因为 Draw `/` command 仍在 `buildDrawSystemPrompt` 中注入。

## 测试调整

- 删除 `clipByBudget` 与资源查询私有函数测试。
- 改用 SQLite/GORM 测 `resolveReferences` 的 Adapter 行为和 inspector event。
- 保留 `loadCommandSkillPrompt` 测试，因为本切片未迁 command prompt。

## 兼容性与回滚

- Request / Response DTO 不变。
- inspector event shape 不变。
- 如需回滚，可恢复 `references.go` 旧 resolver Implementation；`pkg/composerctx` 不影响其他 Draw 逻辑。

## 验证方案

- `go test ./pkg/composerctx ./pkg/api/drawchat`
- `git diff --check`
