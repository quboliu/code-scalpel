# 01 需求分析 — 修复选区精修锚点丢失（B-MD-1）

task: 202607101330-doccreation-selection-anchor-fix · 级别：A

## 背景
studio ST 语料库用例 B-MD-1（markdown 选区替换）失败，暴露产品级缺陷：`preview_markdown` 存的是模型求助文案「没有提供具体的选中文本（selected_text）」——用户接受该 proposal 即整篇覆盖。

## 目标
1. 前端顶层 `selection_anchor` 字段可靠送达消费端（plan_json.selection_anchor）。
2. replace_range 无锚点时 fail-closed，绝不盲跑生成。

## 用户故事
我在 studio 选中一句话加评论发起精修：AI 精确改写该句，其余全文逐字不变；系统绝不把求助文案当成改写结果。

## 验收
- 新单测 4 条绿（合并/保留原键/坏锚拒绝/无锚 fail-closed）
- 部署后 ST B-MD-1、B-MD-2 转绿
- `make gate` 绿
