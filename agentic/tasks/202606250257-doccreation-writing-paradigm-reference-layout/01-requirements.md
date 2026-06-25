# 需求分析

## 背景

`pkg/api/doccreation/references.go` 已经通过前序切片拆出了 DiagramSet reference、PlanEffects 回填与 source project reference 校验。当前文件仍同时承载 Doc composer Adapter 与 writing paradigm / template version 查询。`validateTemplateVersion` / `findTemplateVersionWithDB` 被 Plan、Preset、Proposal、生成与模板推荐路径复用，不是 composer Adapter 的私有 helper。

## 目标

- 新增 `pkg/api/doccreation/references_writing_paradigms.go`。
- 将 `validateTemplateVersion` 与 `findTemplateVersionWithDB` 移入新文件。
- 保持 SQL 查询、active status、published pointer、visibility scope 与 `ErrTemplateNotFound` 语义完全不变。
- 让 `references.go` 更聚焦于 Doc composer Adapter 与 command prompt glue code。

## 非目标

- 不重命名 `templateVersionRecord`。
- 不改变 writing paradigm canonical id 规则。
- 不修改 `composerctx` 的解析行为。
- 不修改模板列表、模板创建、推荐算法或前端候选浮层。
- 不修改数据库、路由或部署配置。
- 不处理依赖安全告警。

## 用户故事

作为维护 Doc Workbench Plan / Proposal / Template 的工程师，我希望 writing paradigm version 查询规则集中在一个内部 Module 中，这样后续调整范式可见性、published pointer 或系统范式例外时，不需要进入 composer Adapter 文件中查找。

## 输入与输出

- 输入：`references.go` 中的 writing paradigm version 校验和查询函数。
- 输出：新增 `references_writing_paradigms.go` 承载 writing paradigm reference 查询 Implementation。

## 影响范围

- `pkg/api/doccreation/references.go`
- `pkg/api/doccreation/references_writing_paradigms.go`
- 本任务目录文档

## 约束

- 必须先完成需求、现状和设计文档，再改代码。
- 只移动 Implementation，不改变行为。
- 必须通过 `doccreation` 包测试、更宽 API / agent 测试、server 构建和 diff 检查。

## 风险

- 移动函数后遗漏 `gorm`、`models`、`assets` import，导致编译失败。
- 误改 `document_template_versions v` 与 `document_templates t` 的 join / select 字段。
- 误改 `PublishedPointerEquals("v.id")`，导致非 published 版本可见或已发布版本不可见。
- 误改 `uuid.Nil` 判断或错误类型。

## 验收

- `validateTemplateVersion` 与 `findTemplateVersionWithDB` 位于 `references_writing_paradigms.go`。
- `references.go` 不再包含 writing paradigm DB 查询 Implementation。
- 所有现有测试与构建通过。
