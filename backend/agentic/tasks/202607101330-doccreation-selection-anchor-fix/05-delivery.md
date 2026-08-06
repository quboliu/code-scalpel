# 05 交付总结与闭环

task: 202607101330-doccreation-selection-anchor-fix · 状态：已闭环

ST 用例 B-MD-1 抓获的「选区精修整体失效」修复：契约对齐（CreatePlanRequest 新增顶层
selection_anchor → 合并进 plan_json.selection_anchor 消费端唯一读取位置）+ fail-closed
守卫（replace_range 无锚点 400，绝不盲跑、求助文案不再可能成为 proposal）。
前端零改动（它发的字段一直是对的）。单测 4 条 + 线上 ST 转绿。
