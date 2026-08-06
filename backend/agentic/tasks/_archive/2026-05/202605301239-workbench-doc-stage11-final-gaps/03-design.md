# 03-design.md

## 最终方案

- `CreatePlan` / `UpdatePlan` 对 `plan_json` 增加 `template_recommendation` metadata。
- 当用户已选择模板时，推荐记录说明“已选择模板，系统按该模板约束结构”。
- 当用户未选择模板但存在可见模板时，系统按 goal 与模板名称/slug 简单匹配；无匹配时推荐列表中第一个可见模板，并说明用户可保持无模板。
- `GeneratePlan` 在 proposal `patch_json` 增加 `namespace_chain`：默认 `doc`，有 diagram refs 时追加 `draw`。
- 前端当前计划展示模板推荐理由；trace/evidence 面板展示 namespace chain badge。
- 扩展 `workbench-doc-publish-smoke.mjs`，创建第二个 project，把同一 revision 发布到第二个 Space path，验证 metadata document/revision 一致。

## 兼容性

- `template_recommendation` 只写入 plan_json，不改变 `document_template_version_id`。
- `namespace_chain` 是 patch_json 增量字段；旧 proposal 没有该字段时 UI 不展示。
- 发布 smoke 只增加验证，不改变业务 API。

## 验证方案

- Go 单测覆盖 plan_json template recommendation 与 namespace chain 函数。
- 前端 `tsc --noEmit` 覆盖新增展示。
- 完整 Workbench Doc smoke，重点观察发布专项 pass 数增加并通过。
