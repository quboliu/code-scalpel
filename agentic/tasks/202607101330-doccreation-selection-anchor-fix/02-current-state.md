# 02 现状分析

task: 202607101330-doccreation-selection-anchor-fix

## 证据链（运行产物优先）

1. ST 用例 B-MD-1 失败：proposal 的 preview_markdown = 模型求助文案「没有提供具体的选中文本」。
2. psql 实证：该用例的 plan 行 `operation_intent=replace_range`（正常）、**`plan_json={}`**（锚点丢失）。
3. 源码定位：
   - 前端 `docCreation.ts` 以**顶层** `selection_anchor` 字段发送（一直如此）。
   - 后端 `CreatePlanRequest`（dto_plan.go:9-29）**没有** `selection_anchor` 字段 → Gin 绑定静默丢弃。
   - 消费端唯一读取位置是 `plan_json.selection_anchor`：`agent_input.go:60,123`（进 prompt 的 withSelectionRewrite）与 `markdown_patch.go:94 parsePlanSelectionAnchor`（apply 锚定）。
   - 结论：**前后端契约错位**——前端顶层 vs 后端 plan_json 嵌套，选区从未送达模型；无锚点时生成照跑（无守卫），求助文案被 `proposal_build` 原样存为 preview_markdown。

## 影响面

- 线上 studio「选区精修」（标注选中文本 → replace_range）整体失效：模型盲改或求助。
- 求助文案 proposal 被接受时覆盖全文（数据破坏风险）。
- 上游（AiPanel.sendDoc → docCreation.createDocPlan）无需改动——它发的字段一直是对的。
