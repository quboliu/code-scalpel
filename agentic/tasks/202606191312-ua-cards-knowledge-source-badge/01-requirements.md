# 01 需求分析

## 文档信息

- Task ID: 202606191312-ua-cards-knowledge-source-badge
- 需求标题: Cards Knowledge 数据源来源标识
- 日期: 2026-06-19
- 负责人: Codex
- 关联需求/工单: UA Cards 视图全量对标持续迭代

## 1. 需求背景

Cards Knowledge 模式已经优先使用后端 UA-shaped native knowledge graph；如果 native source 缺失或异常，会回落到由结构图投影出来的 KnowledgeGraph。当前 UI 没有直接告诉用户当前看到的是 native 还是 fallback。

## 2. 目标与非目标

### 2.1 目标

- 在 Knowledge 模式中显示当前数据源来源。
- native 加载成功时显示 UA native。
- missing/no content/not implemented 时显示 projected fallback。
- invalid/request error 时显示 degraded fallback，并继续保留 warning issues。
- 不阻断 Cards 首屏，不改变 knowledge fetch 行为。

### 2.2 非目标

- 本轮不做后端 cache/singleflight。
- 本轮不改 native knowledge API schema。
- 本轮不重构 warning banner。

## 3. 用户故事

1. 作为用户，我希望知道 Knowledge 视图当前是否来自后端 native knowledge graph。
2. 作为调试者，我希望 fallback 状态不会静默发生。
3. 作为维护者，我希望 source status 是显式 prop，后续性能和来源面板可继续扩展。

## 4. 影响范围

- `CardsGraphPage.tsx`
- `CardsGraphView.tsx`
- `locales.ts`
- `cards.module.css`
- focused tests

## 5. 风险点

| 风险点 | 影响 | 概率 | 应对 |
| --- | --- | --- | --- |
| badge 文案占用画布 | 视觉干扰 | 低 | 使用右下角小型 badge，类似 domain badge |
| 状态误判 | 用户被误导 | 低 | 直接使用 `CardsUaKnowledgeSourceResult.status` |
| fallback 被误认为错误 | 体验变差 | 中 | missing 状态用 info 语义，invalid/request_error 用 warning 语义 |

## 6. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | native badge | loaded 时显示 UA native 与节点/边统计 |
| AC-2 | fallback badge | missing 时显示 projected fallback |
| AC-3 | degraded badge | invalid/request_error 时显示 degraded fallback |
| AC-4 | 验证闭环 | focused tests、build、desktop/mobile smoke 通过并部署 |

## 7. 结论

- 是否进入现状分析: 是
- 是否存在阻塞: 无
