# 01 需求分析

## 背景

Composer Context Resolution 已完成共享 Module、Cody / code-agent Adapter 和 Draw Adapter 迁移。按已确认顺序，最后迁移 Doc Workbench Adapter：把 `composerctx.Result.PlanEffects` 接回 `CreatePlanRequest`，并保留 `CreatePlan` 既有 Plan 校验链。

## 目标

1. 将 Doc Workbench 的结构化 `@` 引用归并接入 `pkg/composerctx`。
2. 用 `PlanEffects` 写回 `SourceProjectIDs`、`DocumentTemplateVersionID` 和 `PlanJSON.diagram_set_ids`。
3. 保留后续 `validateSourceProjectIDs`、`validateTemplateVersion`、`validateDiagramSetIDsWithDB` 校验链。
4. 对 doc 表面支持的无效/不可见引用返回既有错误类型；对不支持的 kind 继续丢弃并记录日志。
5. 顺手用 `composerctx.Command` 结果替代 Doc 本地 command skill prompt 查询。

## 用户故事

- 作为 Doc Workbench 用户，我希望 `@codeset`、`@diagram_set`、`@writing_paradigm` 仍折叠进 Plan 字段，同时遵守共享 Composer Context Resolution 规则。
- 作为维护者，我希望 Doc 不再自己解释 template version id、Fork-first 和 command skill 可见性。
- 作为后续开发者，我希望 Doc 的 Plan 校验链继续作为写入前最后一道防线。

## 非目标

- 不修改 Doc Workbench 前端 registry。
- 不修改 Plan 数据结构或数据库结构。
- 不修改 Draw / Cody / code-agent。
- 不改变显式字段 `SourceProjectIDs`、`DocumentTemplateVersionID`、`PlanJSON` 的校验规则。

## 输入输出

- 输入：`CreatePlanRequest.References`、`CreatePlanRequest.Command`、`userID`。
- 输出：更新后的 `CreatePlanRequest` 字段，以及可选 command prompt。

## 验收

1. Doc `@` 引用通过 `pkg/composerctx` 解析成 `PlanEffects`。
2. 旧 template id 兼容输入能落成实际 `document_template_versions.id`。
3. 无效或不可见的受支持 ref 返回既有错误。
4. `go test ./pkg/composerctx ./pkg/api/doccreation` 通过。
5. 任务文档、验证记录、交付记录和命令记录完整。
