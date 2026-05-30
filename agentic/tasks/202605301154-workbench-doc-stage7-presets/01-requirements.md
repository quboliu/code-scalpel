# 01-requirements

任务：`202605301154-workbench-doc-stage7-presets`
级别：P（新增数据库表）。

## 背景

PRD 的 US-34 要求用户能把创作计划保存为 preset，以复用常见创作流程。当前 Workbench Doc 的 plan 已是一等记录，但只能作为单次生成过程存在，用户不能把成熟的目标、模板、图表、来源策略、apply mode 和 plan_json 保存为可复用配置。

## 目标

- 新增 `doc_creation_presets` 一等模型。
- 支持从现有 plan 保存 preset。
- 支持列出当前用户 presets。
- 支持从 preset 创建新的 doc creation plan，并可指定当前 draft 作为 target document。
- 前端 Workbench Doc 提供保存 preset 与套用 preset 的入口。
- 提供专项 smoke 覆盖保存、列出、套用、生成。

## 非目标

- 不实现完整 preset 管理页。
- 不实现 preset 分享、团队 preset、系统 preset。
- 不实现复杂变量表单或 preset marketplace。

## 输入输出

- 输入：现有 `doc_creation_plans`、用户 preset 名称、可选描述和 tags、可选目标文档。
- 输出：`doc_creation_presets` 记录，以及从 preset 创建的新 `doc_creation_plans`。

## 影响范围

- 数据库：新增 `doc_creation_presets` 表，由 GORM AutoMigrate 管理。
- 后端：`internal/models/doc_creation.go`、`cmd/server/main.go`、`pkg/api/doccreation`。
- 前端：`web/app/src/lib/api.ts`、`web/app/src/app/(dashboard)/workbench/doc/page.tsx`。
- 验证：新增 `scripts/workbench-doc-preset-smoke.mjs`。

## 高风险改动评估

- 风险：新增表可能影响启动迁移。缓解：只新增独立表，不改既有表字段，不参与旧查询路径。
- 风险：preset 中保存的 template/diagram/project 引用后续可能失效。缓解：套用 preset 创建 plan 时复用现有 CreatePlan 校验路径，失效则返回明确错误。
- 风险：前端套用 preset 覆盖当前编辑态。缓解：只设置 active plan，不直接修改文档正文。

## 回滚方案

- 应用层回滚：移除 presets routes/UI，既有 doc creation plan/proposal/revision 不受影响。
- 数据层回滚：保留孤立 `doc_creation_presets` 表不影响运行；如必须清理，可手动 `DROP TABLE doc_creation_presets`。

## 灰度/分批发布建议

- 先仅开放 owner-only 私有 preset，不做分享。
- 观察 preset 创建/套用错误率，再决定是否做系统 preset 或团队 preset。

## 监控观察点

- `POST /doc-creation/presets` 4xx/5xx。
- `POST /doc-creation/presets/:id/use` 4xx/5xx。
- 迁移启动日志中 `AutoMigrate` 是否成功。

## 验收标准

- 能从已存在 plan 保存 preset。
- 能列出当前用户 presets，其他用户不可见。
- 能从 preset 创建新的 plan。
- 从 preset 创建的 plan 能继续 confirm/generate。
- Go test、TS 编译、Docker build、API/browser 回归、Stage 7 专项 smoke 均通过。
