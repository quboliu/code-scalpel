# 03-design

任务：`202605301136-workbench-doc-stage6-doc-draw-integration`

## 候选方案

| 方案 | 描述 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A | 前端直接调用 `/diagrams` 保存用户粘贴的代码 | 实现快 | provenance 不可信，绕过 proposal，重复管理页职责 | 不采用 |
| B | Doc Creation 后端从 proposal markdown 抽取图表块并调用 Diagram Sets 服务保存 | provenance 清楚，职责边界正确，可测试 | 需要新增聚合 API 和抽取逻辑 | 采用 |
| C | 完整嵌入 Draw 编辑器并返回 proposal | 体验完整 | 超出本阶段，涉及 Draw runtime 和复杂状态同步 | 后置 |

## 最终方案

采用方案 B。

### 后端

- 在 doccreation 中新增 diagram asset publisher 接口，并由 router 注入现有 `diagramset.Service`。
- `GeneratePlan` 在选中 diagram sets 时加载 diagram set 详情，生成标准 Markdown fenced code block，并写入 proposal preview / markdown_patch / revision。
- `diagram_usages` 扩展为包含 `diagram_set_id`、`role`、`name`、`engine`、`source_kind`、`latest_version_no`。
- 新增 `POST /doc-creation/proposals/:id/diagrams`：
  - 验证 proposal 属于当前用户。
  - 从 proposal preview markdown 中按 `diagram_index` 抽取 fenced code block。
  - 只接受支持的 diagram engine：`mermaid`、`plantuml`、`graphviz`、`d2`、`markmap`、`excalidraw`、`drawio`。
  - 调用 Diagram Sets service 创建 `source_kind=ai_generated` 的 DiagramSet。
  - 创建 v1 DiagramSetVersion，`template_body` 使用 proposal 中的图表 DSL。
  - 返回 proposal、diagram_set、diagram_set_version、diagram_block。
- 修正 DiagramSet 创建 ownership：用户/AI 创建的 diagram set 必须写 `owner_id`。

### 前端

- `api.docCreation.saveProposalDiagramAsset(proposalId, data)`。
- Workbench Doc 的 evidence 区解析 proposal preview 中的 diagram fenced blocks。
- 每个 diagram block 显示 engine、标题、代码行数，并提供“保存为图表资产”。
- 保存成功后 toast 展示 DiagramSet 名称；资产后续仍由 `/diagram-sets` 管理。

### 兼容性

- 没有 diagram set 的 plan 行为不变。
- 老 proposal 没有 fenced diagram block 时，保存 API 返回 400，不影响 apply/reject。
- DiagramSet public create API 仍默认创建 `source_kind=user`；AI generated 仅通过服务层聚合入口创建。

### 回滚方案

- 可移除 doccreation 新 route 与前端按钮；既有 draft/proposal/revision/Space 发布不依赖该 API。
- DiagramSet ownership 修正为向前兼容，新数据更完整，不影响旧行读取。

### 验证方案

- Go test：`./pkg/api/doccreation ./pkg/api/diagramset`。
- TypeScript：`cd web/app && npx -y tsc --project tsconfig.json --noEmit`。
- Docker production build：server/frontend。
- 回归：Doc Creation API smoke、Workbench Doc browser smoke。
- Stage 6 专项 smoke：选择 diagram set 生成文档，断言 fenced code block、保存 proposal diagram asset、验证 returned DiagramSet/Version。
