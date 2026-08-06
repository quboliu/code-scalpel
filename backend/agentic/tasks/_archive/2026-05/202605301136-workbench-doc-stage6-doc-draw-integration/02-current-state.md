# 02-current-state

任务：`202605301136-workbench-doc-stage6-doc-draw-integration`

## 当前实现

- `doc_creation_plans.plan_json` 已支持 `diagram_set_ids`。
- `GeneratePlan` 会校验 diagram set IDs，并把 `diagram_set_ids`、`diagram_usages`、diagram evidence refs 写入 proposal patch/evidence。
- Workbench Doc 右栏已能选择 diagram sets，并在 evidence 区展示 diagram refs。
- `renderSourceScope` 只写“已选择 N 个图表模板作为图表格式参考”，未把图表 DSL 内联到正文。
- `diagram_usagesForDiagramSetIDs` 只保存 ID 和 role，没有 engine/name/version/source 等可执行信息。
- `diagramset.Service.Create` 可创建用户图表，但当前只写 `author`，没有写 `owner_id`；这会影响 doccreation 的 `owner_id = userID` visibility 校验。
- DiagramSet versions 已存在 `CreateVersion`，可以保存 immutable diagram body。
- `/diagram-sets` 和 `/workbench/draw` 已是图表资产与绘图能力入口，Workbench Doc 不应复制管理 UI。

## 关键路径

1. 前端选择 diagram sets。
2. `createPlan` 把 `diagram_set_ids` 放入 `plan_json`。
3. `GeneratePlan` 校验 diagram sets。
4. 当前 proposal preview 只含文本来源范围。
5. apply 后 revision 保存 diagram usages，但正文没有图表代码块。
6. 用户若想保存图表，只能离开 Workbench Doc 手动去 Draw/Diagram Sets 重新创建。

## 已知问题

- US-28：图表以内联 Markdown 代码块进入文档，未闭环。
- US-29：高价值图表保存为图表资产，未闭环。
- Doc/Draw trace 目前只能通过 proposal evidence 看到 diagram refs，没有沉淀动作。

## 上下游影响

- 上游：文档生成、agent result、diagram set 选择器。
- 下游：revision markdown、Space 发布内容、Diagram Sets 资产库、后续 Draw 编辑入口。
