# 05-delivery

任务：`202605301136-workbench-doc-stage6-doc-draw-integration`
交付日期：2026-05-30
闭环状态：已闭环。

## 需求分析摘要

Stage 6 目标是闭环 PRD 中 Doc/Draw 联动的两个核心用户故事：图表应先以内联 Markdown 代码块进入文档，且高价值图表应可保存为 Diagram Sets 资产复用。该能力必须保持 Workbench Doc 的创作定位，不替代 `/diagram-sets` 管理页。

## 现状分析摘要

改动前 Workbench Doc 已能选择 diagram set，并把 diagram refs 写入 proposal evidence 与 revision metadata，但正文没有标准图表代码块，也没有从 proposal 保存图表资产的 API。Diagram Sets 已有资产和版本模型，但 `Create` 未写 `owner_id`，会影响后续用户资产可见性校验。

## 设计方案摘要

最终采用 Doc Creation 聚合方案：生成 proposal 时根据选中的 diagram set 注入 Markdown fenced code block；保存资产时由 `POST /doc-creation/proposals/:id/diagrams` 从 proposal preview 中抽取图表块，再调用 Diagram Sets service 创建 `source_kind=ai_generated` 的 DiagramSet 和 v1 DiagramSetVersion。前端只展示 proposal 中已有图表块并触发保存，不允许绕过 proposal 任意提交 source。

## 实施内容

- DiagramSet service 新增 `CreateAIGenerated`，并修正 `Create` / `CreateAIGenerated` 均写入 `owner_id`。
- Doc Creation service 新增 `DiagramAssetPublisher` 注入点。
- `GeneratePlan` 改为加载 diagram set 详情，并在 proposal/revision markdown 中注入 `workbench-doc-diagram` marker 与 fenced code block。
- `diagram_usages` 扩展记录 diagram set name、engine、source_kind、latest_version_no。
- 新增 `POST /doc-creation/proposals/:id/diagrams`，从 proposal 图表块保存 DiagramSet 资产和版本。
- Workbench Doc evidence 面板新增“图表代码块”区域和“保存为图表资产”按钮。
- API client 新增 `saveProposalDiagramAsset`。
- 新增 `scripts/workbench-doc-draw-smoke.mjs`。

## 验证结果

- `go test ./pkg/api/doccreation ./pkg/api/diagramset` 通过。
- `cd web/app && npx -y tsc --project tsconfig.json --noEmit` 通过。
- server/frontend Docker production build 通过。
- smoke stack 健康检查通过：API `8280`、Web `3200` 均为 200。
- Doc Creation API smoke 通过：`pass=24 fail=0 total=24`。
- Workbench Doc browser smoke 通过。
- Stage 5 Space 发布专项 smoke 通过：`pass=21 fail=0 total=21`。
- Stage 6 Doc/Draw 专项 smoke 通过：`pass=14 fail=0 total=14`。

## 交付总结与闭环结论

Stage 6 已闭环：Workbench Doc 能把选中的 diagram set 转成文档内联图表代码块，并能从 proposal 保存高价值图表为 Diagram Sets AI-generated 资产和版本；保存后的资产可再次作为 Workbench Doc diagram set 输入复用。PRD 中 US-28、US-29 与 Doc/Draw 联动后置项可标记为已闭环。下一阶段进入 Stage 7：创作 preset 保存和复用。
