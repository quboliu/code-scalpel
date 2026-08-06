# 03 方案设计

## 候选方案对比

1. **保留 `mergeReferencesIntoPlanReq`，仅补 template id 兼容**
   - 优点：改动少。
   - 缺点：继续复制共享 Module 语义，Locality 不改善。
   - 结论：不采用。

2. **直接信任 `PlanEffects`，丢弃所有 dropped refs**
   - 优点：和 Draw / Cody 的 drop 行为一致。
   - 缺点：Doc 的 `@` 引用会影响 Plan 字段，静默丢弃用户选中的受支持 ref 不够明确。
   - 结论：不采用。

3. **Doc Adapter 调用 `composerctx`，合并 `PlanEffects`，并把受支持 ref 的 dropped reason 映射为既有错误**
   - 优点：共享 Module 成为解析真源；Plan 校验链继续保留；错误语义清晰。
   - 缺点：Adapter 需要维护 doc 支持 kind 到既有错误类型的映射。
   - 结论：采用。

## 最终方案

1. `Reference` 与 `CommandInvocation` 改为 `composerctx` 类型别名。
2. 新增 `applyComposerContextToPlanReq(userID, req)`：
   - 过滤 doc 支持的 refs：`codeset`、`diagram_set`、`writing_paradigm`。
   - 调用 `composerctx.NewResolver(s.db).Resolve(...)`。
   - 把 `PlanEffects.SourceProjectIDs` 并入 `req.SourceProjectIDs`。
   - 把 `PlanEffects.DocumentTemplateVersionID` 写入 `req.DocumentTemplateVersionID`。
   - 把 `PlanEffects.DiagramSetIDs` 并入 `req.PlanJSON.diagram_set_ids`。
   - 对受支持 ref 的 dropped reason 返回既有错误：invalid id → `ErrInvalidRequest`；不可见/不存在 → 对应 not found 错误。
   - 返回可选 `CommandResult`，由 `CreatePlan` 继续调用 `buildGoalWithCommandPrompt`。
3. 删除 Doc 本地 `loadCommandSkillPrompt`。
4. 保留 `buildGoalWithCommandPrompt` 与小工具函数。

## 兼容性与回滚

- DTO JSON 字段不变。
- 显式 Plan 字段校验链不变。
- 如需回滚，可恢复 `mergeReferencesIntoPlanReq` 和本地 command skill prompt 查询。

## 验证方案

- `go test ./pkg/composerctx ./pkg/api/doccreation`
- `git diff --check`
