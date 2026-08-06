# 02 现状分析

## 文档信息

- Task ID: 202605300600-workbench-doc-prd-full
- 需求标题: Workbench Doc PRD 全量阶段推进（自动应用、plan JSON 编辑、版本恢复/复用）
- 日期: 2026-05-30

## 1. 当前实现位置

- 处理链路主入口：`web/app/src/app/(dashboard)/workbench/doc/page.tsx`
- 后端聚合 API：`pkg/api/doccreation/{handler,service,dto}.go`
- API helpers：`web/app/src/lib/api.ts`

## 2. 当前实现机制

- 生成链路为：Plan -> Proposal -> 人工确认/接受。
- `createPlan` 与 `updatePlan` 已支持 `apply_mode` 字段，但 `workbench` 仍固定传 `confirm`，未消费 auto。
- 版本 timeline 只支持展示，缺少恢复和 fork 动作。
- `plan_json` 在 create/update 时可传入，但未提供 UI 编辑面。

## 3. 已有能力

- PRD 已完成项：
  - 草稿列表/选择（`/doc-creation/drafts`）
  - 文档/图表模板与来源选择
  - plan -> proposal -> apply/reject
  - 证据展示面板
  - 手写草稿自动 revision 记录

## 4. 主要缺口

- 无自动应用模式（`plan.apply_mode = auto` 未触发自动 apply）。
- 无 plan JSON 可视化/编辑。
- 无恢复与另存旧 revision 的端点和 UI 交互。
- 手工生成后再次同步 plan 与 plan_json 的交互仍较刚性。

## 5. 现状结论

- 现有数据模型已具备 `documents.forked_from_document_id` 等字段，可直接承载 fork 场景。
- 需要补齐文档 API 与前端交互，不涉及大规模模型变更。
