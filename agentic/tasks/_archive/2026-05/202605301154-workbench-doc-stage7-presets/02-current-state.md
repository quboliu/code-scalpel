# 02-current-state

任务：`202605301154-workbench-doc-stage7-presets`

## 当前实现

- `DocCreationPlan` 已保存 goal、source_project_ids、document_template_version_id、apply_mode、web_policy、operation_intent、plan_json。
- Workbench Doc 可以创建、更新、确认、生成 plan。
- 前端右栏已经有 plan_json 编辑和保存能力。
- 代码库没有 `doc_creation_presets` 模型、表、API 或 UI。
- 矩阵中 US-34 标记为未实现。

## 当前缺口

- 成熟 plan 不能保存为可复用 preset。
- 新文档不能从 preset 快速恢复常见创作设置。
- 没有 preset owner-only 权限边界。
- 没有 preset 复用回归测试。

## 影响上下游

- 上游：当前 active plan 和 Workbench Doc 表单状态。
- 下游：CreatePlan/ConfirmPlan/GeneratePlan 仍负责最终校验和生成。
- 数据：新增表只保存 preset，不修改既有 plan/proposal/revision 表。
