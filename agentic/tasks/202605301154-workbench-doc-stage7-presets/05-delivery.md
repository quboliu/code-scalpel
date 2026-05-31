# 05-delivery

任务：`202605301154-workbench-doc-stage7-presets`
交付日期：2026-05-30
闭环状态：已闭环。

## 需求分析摘要

Stage 7 目标是闭环 PRD US-34：用户能把成功创作计划保存为 preset，并在后续草稿中复用常见流程。由于涉及新增 `doc_creation_presets` 表，本任务按 P 级处理，明确风险、回滚和验证要求。

## 现状分析摘要

改动前 `doc_creation_plans` 已保存完整创作配置，但只能服务单次生成；没有 preset 模型、API、UI 或 owner-only 权限边界。前端也无法把 active plan 快速保存或套用。

## 设计方案摘要

最终新增 `DocCreationPreset` 一等模型，而不是复用 plan status 或 localStorage。后端提供 list/create/use/delete API；create 支持从现有 plan 复制字段，use 通过现有 CreatePlan 校验路径创建新的 draft plan。前端在 Workbench Doc 右栏提供轻量保存/套用入口，不做完整 preset 管理页。

## 实施内容

- 新增 `DocCreationPreset` model 和 AutoMigrate 注册。
- 新增 `GET /doc-creation/presets`。
- 新增 `POST /doc-creation/presets`。
- 新增 `POST /doc-creation/presets/:id/use`。
- 新增 `DELETE /doc-creation/presets/:id`。
- Doc Creation service 实现 owner-only list/create/use/delete。
- Workbench Doc 右栏新增“创作 preset”区域，支持保存当前 active plan 和套用已有 preset。
- API client 新增 preset 类型和方法。
- 新增 `scripts/workbench-doc-preset-smoke.mjs`。

## 验证结果

- `go test ./pkg/api/doccreation` 通过。
- `cd web/app && npx -y tsc --project tsconfig.json --noEmit` 通过。
- server/frontend Docker production build 通过。
- smoke stack 健康检查通过：API `8280`、Web `3200` 均为 200。
- Doc Creation API smoke 通过：`pass=24 fail=0 total=24`。
- Workbench Doc browser smoke 通过。
- Stage 5 Space 发布专项 smoke 通过：`pass=21 fail=0 total=21`。
- Stage 6 Doc/Draw 专项 smoke 通过：`pass=14 fail=0 total=14`。
- Stage 7 preset 专项 smoke 通过：`pass=12 fail=0 total=12`。

## 交付总结与闭环结论

Stage 7 已闭环：用户可以把当前创作计划保存为私有 preset，后续可从 preset 创建新 plan 并继续 confirm/generate；同名冲突、owner-only、删除均有验证。PRD 中 US-34 与 preset 预留项可标记为已闭环。下一阶段进入 Stage 8：文档协作者权限边界。
