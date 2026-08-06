# 需求分析

## 背景

`pkg/api/doccreation/references.go` 当前同时承载 Doc composer adapter、codeset 引用校验、写作范式版本解析、diagram set 引用校验与读取、以及 plan_json 中 `diagram_set_ids` 合并逻辑。领域词表明确：Doc composer 的上下文引用来自 `@项目`、`@图集`、`@模板` 三类资源；其中 `@图集` 对应 `DiagramSet`，用于取证和生成 proposal 时注入 diagram usage。

随着前序重构推进，`references.go` 已成为剩余较厚 Module 之一。diagram set 引用相关 Implementation 与 `proposal_render.go`、`markdown_patch.go`、`plans_generation.go` 等路径共享 `diagramReference`，适合独立成一个更具 locality 的内部 Module。

## 目标

- 新增 `pkg/api/doccreation/references_diagrams.go`。
- 将 `diagramReference`、`validateDiagramSetIDsWithDB`、`findDiagramReferencesWithDB`、`diagramReferenceIDs`、`diagramUsagesForDiagramReferences` 移入新文件。
- 保持所有函数名、返回值、错误语义、DiagramSet 权限 scope 和 `diagram_set_ids` 数据结构不变。
- 让 `references.go` 更聚焦 composer adapter、Project 和 Writing Paradigm reference。

## 非目标

- 不修改 composer shared resolver。
- 不改变 `RefKindDiagramSet` 支持范围。
- 不改变 `CreatePlanRequest.PlanJSON` 中 `diagram_set_ids` 的格式。
- 不改变 DiagramSet visibility / published pointer 的现有权限判断。
- 不新增测试用例；本轮依赖既有 references、generation、proposal tests 验证迁移等价性。

## 用户故事

作为维护 Doc Workbench 上下文引用的工程师，我希望 DiagramSet reference 的校验、读取和 usage 输出聚集在一个文件里，这样后续调整 `@图集`、diagram usage metadata 或 DiagramSet 权限谓词时，不需要进入混合的 `references.go` 与 `shared_helpers.go` 之间来回查找。

## 输入输出

- 输入：`references.go` 中的 diagram reference type 与 DiagramSet 查询函数；`shared_helpers.go` 中的 diagram reference usage helper。
- 输出：新增 `references_diagrams.go` 承载上述 diagram-specific Implementation。

## 影响范围

- `pkg/api/doccreation/references.go`
- `pkg/api/doccreation/shared_helpers.go`
- `pkg/api/doccreation/references_diagrams.go`
- 本任务目录下的流程文档

## 约束

- 必须先完成需求、现状和设计文档，再改代码。
- 必须保持现有 Interface 和行为不变。
- 必须通过 `doccreation` 包测试、更宽 API / agent 测试、server 构建和 diff 检查。

## 风险

- 移动 `diagramReference` 后遗漏调用点，导致编译失败。
- 误改 DiagramSet visibility scope，导致 `@图集` 权限行为变化。
- 误改 usage metadata 字段，影响 proposal render 或 patch 记录。

## 验收标准

- diagram-specific 函数和 type 位于 `references_diagrams.go`。
- `references.go` 不再包含 `diagramReference`、`validateDiagramSetIDsWithDB`、`findDiagramReferencesWithDB`。
- `shared_helpers.go` 不再包含 `diagramReferenceIDs`、`diagramUsagesForDiagramReferences`。
- 测试、构建和 diff 检查全部通过。
