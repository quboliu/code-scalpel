# 03-design

任务：`202605301154-workbench-doc-stage7-presets`
级别：P。

## 候选方案

| 方案 | 描述 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A | 前端 localStorage 保存 preset | 快 | 不跨设备、不可审计、不能被 API/agent 复用 | 不采用 |
| B | `doc_creation_presets` 一等表，后端 API 保存/套用 | 可审计、可权限控制、可测试 | 需要 DB schema | 采用 |
| C | 复用 `doc_creation_plans` 加 status=preset | 少一张表 | 混淆一次性 plan 与模板配置，查询/生命周期复杂 | 不采用 |

## 最终方案

采用方案 B。

### 数据模型

新增 `DocCreationPreset`：

- `id`
- `user_id`
- `name`
- `description`
- `goal`
- `output_language`
- `source_project_ids`
- `document_template_version_id`
- `apply_mode`
- `web_policy`
- `operation_intent`
- `plan_json`
- `tags`
- `last_used_at`
- `created_at`
- `updated_at`

约束：`user_id + name` 唯一，默认 owner-only。

### API

- `GET /doc-creation/presets`：列出当前用户 presets。
- `POST /doc-creation/presets`：从 `from_plan_id` 或显式字段创建 preset。
- `POST /doc-creation/presets/:id/use`：从 preset 创建新的 draft plan，可指定 `target_document_id`。
- `DELETE /doc-creation/presets/:id`：删除当前用户 preset。

### 前端

- Workbench Doc 右栏新增“创作 preset”区域。
- 支持输入 preset 名称并保存当前 active plan。
- 支持从列表选择 preset 并套用到当前草稿。
- 套用后设置 `activePlan`，让现有 plan_json 同步逻辑更新 UI。

### 兼容性

- 不影响无 preset 用户。
- 失效引用在套用时走现有 plan 校验，返回错误而不是创建坏 plan。
- 不改变 existing plan lifecycle。

### 验证方案

- Go test：doccreation preset 创建/列出/套用/删除、owner-only。
- TS 编译。
- Docker build + health。
- Doc Creation API smoke、Workbench Doc browser smoke、Stage 5/6 专项 smoke。
- Stage 7 专项 smoke：创建 plan -> 保存 preset -> list -> use -> confirm/generate。
