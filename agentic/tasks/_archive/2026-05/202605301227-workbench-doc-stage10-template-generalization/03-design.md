# 03-design.md

## 任务级别

本阶段新增 Doc Creation 聚合 API，属于公共接口扩展，按 P 级处理。需要记录风险、回滚、灰度和监控观察点。

## 候选方案

| 方案 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- |
| 直接新增独立 template asset 表 | 可以完全隔离 Workbench 产物 | 重复现有一等模板模型，增加资产分裂 | 不采用 |
| 只在前端复制 markdown，让用户手动创建模板 | 后端改动少 | 无法标准验证脱敏和权限，不满足 PRD | 不采用 |
| 在 `/doc-creation` 增加从草稿创建模板 API，复用现有模板表 | 复用模型和 listTemplates，权限集中，易验证 | 需要规则化 sanitizer 和 slug 唯一处理 | 采用 |

## 最终方案

- 新增 `POST /doc-creation/drafts/:id/templates`。
- 请求字段：`revision_id`、`name`、`slug`、`description`、`sanitize`、`tags`。
- 响应字段：`template`、`template_version`、`sanitized`、`removed_markers`。
- 后端只允许草稿 owner 创建模板；collaborator 暂不允许导出模板，避免协作者把 owner 文档资产外流。
- 版本正文来自指定 revision，未指定则用 current revision；没有 current revision 时 fallback 当前 document markdown。
- Generalizer 将首个 H1 替换为 `# {{ title }}`；没有 H1 时补充标题变量。
- Sanitizer 删除 Workbench Doc citation section、citation footnote definition、inline citation marker、diagram marker，并把 UUID 替换成 `{{ project_or_asset_id }}`。
- 新模板使用 `visibility=private`、`owner_id=userID`、`category=workbench-doc`、`version_no=1`、`status=active`，并写 `default_version_id`。
- 前端在创作控制面板加入“保存为模板”，默认开启 sanitize；成功后刷新模板列表并自动选中新模板版本。

## 兼容性

- 不改 `GET /doc-creation/templates` 的原有语义，只让 owner private 模板出现在既有列表里。
- 不影响 system 模板只读和 seed。
- 不修改原草稿、revision 或 proposal。

## 回滚方案

- 回滚新增 handler/service/dto/frontend/API/smoke 即可。
- 数据层没有新增表；若已创建 private 模板，可保留为用户数据，或由管理员按 `category=workbench-doc` 与 owner 审计清理。

## 灰度建议

- 先只在内部用户开放前端入口。
- 观察模板创建量、slug 冲突重试次数、模板生成后的 plan 使用成功率。

## 监控观察点

- `POST /doc-creation/drafts/:id/templates` 的 4xx/5xx 比例。
- `document_templates` private 模板增长量。
- 后续 `CreatePlan` 使用私有模板版本的错误率。

## 验证方案

- Go 单测覆盖从 draft 创建模板、slug 去重、sanitize 清理。
- 前端 `tsc --noEmit` 覆盖新增面板与 API 类型。
- 新增 `workbench-doc-template-smoke.mjs` 覆盖 API 创建、脱敏、listTemplates 可见、plan 可使用。
- 跑完整 Workbench Doc 回归 smoke。
