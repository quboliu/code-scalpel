# 02 现状分析

## 当前实现位置

- 前端共享 Composer 的冻结契约在 `web/app/src/components/composer/types.ts`：`ReferenceKind` 包含 `codeset`、`diagram_set`、`document`、`writing_paradigm`、`diagram_paradigm`、`symbol`、`file`；发送到后端的是结构化 `{kind,id,label}`。
- `pkg/api/drawchat/references.go` 有 Draw 专用解析 Implementation：解析成 prompt 文本，并对成功解析的引用发 `resolve_reference` inspector event。
- `pkg/agent/references.go` 有 Cody / code-agent 专用解析 Implementation：解析成 prompt 文本，支持 command skill prompt、file inline、display metadata，并已更接近当前确认的 system/builtin 例外语义。
- `pkg/api/doccreation/references.go` 不是 inline 解析，而是把引用折叠进 `CreatePlanRequest` 的既有字段，再复用 `CreatePlan` 校验链。
- 候选列表由各前端 surface registry 和现有候选端点提供，不属于本次 Module。

## 关键路径

1. 前端 Composer 选择候选，形成 `{kind,id,label}`。
2. Draw 通过 `Service.resolveReferences` 查库、按预算拼接文本，并向 inspector 发事件。
3. Cody / code-agent 通过 `composeAskQuery` 先注入 command prompt，再注入引用上下文。
4. Doc Workbench 通过 `mergeReferencesIntoPlanReq` 把 `codeset`、`diagram_set`、`writing_paradigm` 映射成 Plan 字段，再走 `validateSourceProjectIDs`、`validateTemplateVersion`、`validateDiagramSetIDsWithDB`。

## 已知问题

1. **语义重复且漂移**：Draw、Cody / code-agent、Doc Workbench 都在解释同一份 Composer 负载，但可见性、版本 id、预算和输出形态不完全一致。
2. **版本化范式 id 漂移**：Doc Workbench 与 Cody 候选使用 `document_template_versions.id`；`pkg/agent` 已优先支持 version id 并兼容 template id；Draw 仍按 template id 查默认版本。
3. **Fork-first 例外不集中**：`pkg/agent` 已允许 builtin diagram set 和 system paradigm；Draw 仍更偏 owner-only；Doc 的最终规则落在 Plan 校验链。
4. **现有测试面偏浅**：`pkg/agent/references_test.go` 与 `pkg/api/drawchat/references_test.go` 测的是各自字符串 Implementation，无法一次锁住共享 Composer Context Resolution 的 Interface。
5. **Doc Workbench 需要结构化结果**：它需要 Plan field effects，而不是 prompt 文本；因此共享 Module 不能只是把现有 resolver 抽成公共字符串函数。

## 影响上下游

- 本切片只新增 Module 和测试，不迁移调用链，因此用户可见行为不应改变。
- 后续迁移时，Draw Adapter 需要从结构化结果派生原 inspector event；Doc Adapter 需要把 Plan field effects 接入既有 Plan 校验链。
- 旧 resolver 在迁移完成前仍保留；旧测试在新 Module Interface 覆盖等价行为后再删除。
