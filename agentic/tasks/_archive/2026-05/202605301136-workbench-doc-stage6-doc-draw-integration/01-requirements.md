# 01-requirements

任务：`202605301136-workbench-doc-stage6-doc-draw-integration`

## 背景

PRD 已把 `/workbench/doc` 定位为跨项目文档创作工作台，不是 `/doc-collections` 或 `/diagram-sets` 的替代管理页。Stage 1-5 已完成草稿、proposal、revision、trace、Space 发布。当前未闭环项是 Doc/Draw 联动：图表模板已经可作为创作输入，但生成正文尚未标准化内联图表代码块，高价值图表也不能从 proposal 沉淀为 Diagram Sets 资产。

## 目标

- 让选中的 diagram set 以可移植 Markdown fenced code block 进入 Workbench Doc 生成结果。
- 在 proposal 维度提供“保存为图表资产”的后端 API，将 proposal 中的图表代码块保存为 Diagram Sets 资产和版本。
- 在 Workbench Doc UI 中显示 proposal 内的图表代码块，并允许用户把指定图表保存为 Diagram Sets 资产。
- 保持 `/diagram-sets` 作为资产管理入口，Workbench Doc 只做创作过程中的沉淀动作。

## 非目标

- 不实现完整 Draw 编辑器嵌入。
- 不实现 Draw Agent 的真实跨 namespace runtime 调用。
- 不实现复杂图表 AST diff 或三方 merge。
- 不新增 `/diagram-sets` 管理页能力。

## 输入输出

- 输入：doc creation plan 的 `plan_json.diagram_set_ids`、proposal preview markdown、用户选择的 diagram block index 和可选资产标题/描述。
- 输出：包含内联图表代码块的 proposal/revision markdown、DiagramSet 资产、DiagramSetVersion 版本、前端 toast 和可继续去 `/diagram-sets` 管理的资产 ID。

## 影响范围

- 后端：`pkg/api/doccreation`、`pkg/api/diagramset`、`pkg/api/router.go`。
- 前端：`web/app/src/lib/api.ts`、`web/app/src/app/(dashboard)/workbench/doc/page.tsx`。
- 验证：新增 Stage 6 专项 smoke，复跑 Go/TS、API/browser 回归。

## 风险

- DiagramSet ownership 若不写 `owner_id`，后续 doccreation 对用户资产的 visibility 校验会失败。
- 直接在 Workbench Doc 创建 DiagramSet 可能与 `/diagram-sets` 管理职责重叠；必须限制为“保存 proposal 图表块为资产”。
- 如果保存 API 允许前端任意传 source，会绕过 proposal provenance；本阶段必须从 proposal markdown 中抽取图表块。

## 验收标准

- 选中 diagram set 后，生成 proposal/current revision 中出现对应 engine 的 fenced code block。
- proposal trace/evidence 仍保留 diagram_set refs。
- `POST /doc-creation/proposals/:id/diagrams` 能从指定 diagram block 创建 `source_kind=ai_generated` 的 DiagramSet 和 v1 DiagramSetVersion。
- 保存的 DiagramSet 带 `owner_id`，后续可作为用户可见 diagram set 使用。
- 前端能展示 proposal 图表块并触发保存。
- 单元测试、TypeScript、Docker build、Doc Creation API smoke、Workbench Doc browser smoke、Stage 6 专项 smoke 均通过。
