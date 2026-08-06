# 需求分析

## 背景

桌面 Cards 视图正在对标 Understand Anything。当前已有 `structural | domain | knowledge` 三种图源，但选择、返回、搜索、详情、路径和导出的状态仍主要围绕 structural 图组织。UA 源码对照审计指出，当前最大风险是 active view 语义泄漏：切到 Domain 或 Knowledge 后，右侧详情、history、selection 可能仍按 structural 解释。

## 目标

- 建立桌面端 active-view 合同，让 `graphViewMode` 成为选择与历史语义的一部分。
- navigation history entry 至少记录 active view、layer/package 和 selected node，不能只存 node id。
- 切换 `structural/domain/knowledge` 时清理不适用于新图源的上下文，避免跨 source 显示错误详情。
- 为后续 domain detail、search/command、export 切片提供稳定接口。

## 非目标

- 不做移动端。
- 不重写全部 Cards 架构为 Zustand。
- 不实现完整 Domain 详情 panel；本切片只提供 active-view 与 history 基础。
- 不改变当前 Neo4j/native graph 数据源。

## 用户故事

- 作为用户，我在 structural、domain、knowledge 之间切换时，不会看到上一种图源的错误选中态或错误详情。
- 作为用户，我在不同图源中点击节点后，历史返回能回到正确图源，而不是只按 structural node id 猜测。
- 作为后续开发者，我可以从 navigation API 中获得当前 active view 上下文。

## 影响范围

- `useCardsNavigation`
- `cardsNavigationHistory`
- `CardsGraphView` 的 view mode 切换接线
- 相关 navigation focused tests

## 约束

- 保持现有 structural drill-in、detail-level 自动提升、container 展开语义。
- 不破坏现有 knowledge 选择与 sidebar。
- 不把移动端纳入本次实现。

## 验收

- navigation history 单测覆盖 source-aware context。
- 切换 view mode 时无效 selection 会被清理，有效 native domain/knowledge selection 可保留或按显式规则处理。
- `npm test` focused navigation tests 通过。

