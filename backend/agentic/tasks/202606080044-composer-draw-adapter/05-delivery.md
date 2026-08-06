# 05 交付总结与闭环

本任务目标是执行 Composer Context Resolution 第三切片：把 Draw Adapter 的结构化 `@` 引用解析接入共享 `pkg/composerctx` Module，同时保留 Draw inspector event。

## 实施内容

1. `pkg/api/drawchat/references.go` 的 `resolveReferences` 改为调用 `pkg/composerctx`。
2. Draw Adapter 保留文本渲染和 `resolve_reference` inspector event。
3. 删除 Draw 本地 `@` 资源查询、默认版本查找和预算截断 Implementation。
4. 重写 Draw 引用测试，改用 SQLite/GORM 覆盖 Adapter 行为与 inspector event。
5. `loadCommandSkillPrompt` 按本切片非目标继续保留，测试同步改用 SQLite/GORM。

## 验证结果

- `go test ./pkg/composerctx ./pkg/api/drawchat`：通过。
- `git diff --check`：通过。
- 旧 Draw `@` resolver 私有函数和浅测试搜索无匹配。

## 闭环结论

第三切片已闭环。Draw 的结构化 `@` 解析已切到共享 `pkg/composerctx` Module；Draw 自身只保留 Adapter 渲染和 inspector event。下一步可以迁 Doc Workbench Adapter，把 `PlanEffects` 接回 `CreatePlanRequest` 并保留既有 Plan 校验链。
