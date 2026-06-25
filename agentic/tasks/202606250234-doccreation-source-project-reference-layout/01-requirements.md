# 需求分析

## 背景

`pkg/api/doccreation/references.go` 经过前序切片后，已拆出 DiagramSet reference 与 PlanEffects 回填逻辑，但仍同时承载 Doc composer Adapter、source project 校验、写作范式版本读取和 command prompt 拼接。`validateSourceProjectIDs` / `validateSourceProjectIDsWithDB` 被 Plan、Preset、Proposal generation 复用，不只是 composer adapter 的局部细节。

## 目标

- 新增 `pkg/api/doccreation/references_projects.go`。
- 将 `validateSourceProjectIDs` 与 `validateSourceProjectIDsWithDB` 移入新文件。
- 保持去重顺序、UUID 校验、owner/visibility scope、错误类型完全不变。
- 让 `references.go` 更专注于 Doc composer Adapter 与写作范式版本引用。

## 非目标

- 不重命名现有 `SourceProjectIDs` 字段。
- 不改变 Project / Codeset 的可见性规则。
- 不修改 `composerctx`。
- 不修改数据库、前端、路由或部署配置。
- 不处理依赖安全告警。

## 用户故事

作为维护 Doc Workbench Plan 的工程师，我希望 source project 引用校验集中在一个内部 Module 中，这样后续调整 `@项目` / source project 的权限、去重或错误语义时，不需要进入 composer adapter 文件里查找。

## 输入与输出

- 输入：`references.go` 中的 source project 校验函数。
- 输出：新增 `references_projects.go` 承载 source project reference 校验 Implementation。

## 影响范围

- `pkg/api/doccreation/references.go`
- `pkg/api/doccreation/references_projects.go`
- 本任务目录文档

## 约束

- 必须先完成需求、现状和设计文档，再改代码。
- 只移动 Implementation，不改变行为。
- 必须通过 `doccreation` 包测试、更宽 API / agent 测试、server 构建和 diff 检查。

## 风险

- 移动函数后遗漏 import，导致编译失败。
- 误改空输入返回 `[]string{}` 的语义。
- 误改重复 ID 去重顺序。
- 误改 `assets.ScopeFor(...).Visible(userID)` 可见性规则。

## 验收

- `validateSourceProjectIDs` 与 `validateSourceProjectIDsWithDB` 位于 `references_projects.go`。
- `references.go` 不再包含 source project DB 查询 Implementation。
- 所有现有测试与构建通过。
