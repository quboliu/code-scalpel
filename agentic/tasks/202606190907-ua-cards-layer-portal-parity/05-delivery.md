# 05 交付总结与闭环

## 文档信息

- Task ID: 202606190907-ua-cards-layer-portal-parity
- 需求标题: Cards 视图补齐 UA layer portal 跨层入口语义
- 日期: 2026-06-19
- 负责人: Codex

## 当前状态

已闭环。

## 第一部分：变更说明

### 1. 改了什么

- 在 Cards structural layer overview 中新增 UA 风格的 layer portal 节点。
- 当当前 layer 内 package 与外部 layer 存在跨层关系时，生成目标 layer portal。
- portal 使用虚线卡片、目标 layer 名称、连接数和入口文案。
- portal 边使用虚线聚合边，保留关系方向和连接数量。
- 点击 portal 进入目标 layer overview，不写入 node visit history。
- 补齐 `portal` node kind 的筛选、detail level、颜色、本地化、tooltip/关系面板兼容。

### 2. 为什么这么改

UA 原生 Structural Graph 在 layer detail 中使用 `PortalNode` 表达“当前层连接到哪些外部层”。本地此前只有项目总览跨层边，以及 package detail 中的 package portal 兜底；进入 layer 后缺少可点击的外部 layer 入口。本轮补齐该语义，同时保留当前 Cards 的 package/file/symbol 分层模型。

### 3. 主要改动文件

| 文件 | 说明 |
| --- | --- |
| `cardsModel.ts` | 派生 layer portal nodes/edges，扩展 `CardsNodeKind` |
| `CardsNodes.tsx` / `cards.module.css` | 新增 portal card 渲染和样式 |
| `useCardsNavigation.ts` | portal click 导航到目标 layer |
| `cardsViewTypes.ts` / `cardsDetailLevel.ts` / `cardsNodeColors.ts` | 补齐 portal 枚举兼容 |
| `cardsNodeLocalization.ts` / `locales.ts` | 补齐中英文 portal 文案 |
| `CardsRelationshipPanel.tsx` | 关系面板可将 layer portal 映射回 layer |
| `ua-cards-model.test.ts` / `ua-cards-navigation-history.test.ts` | 覆盖 portal 生成和点击导航 |

### 4. 风险与回滚

- 风险：layer 视图节点和边数量增加；已限制每个 layer 最多 8 个 portal、24 条 portal 边。
- 回滚：revert 本任务 commit。

## 第二部分：闭环验收

| 验收项 | 结果 | 证据 |
| --- | --- | --- |
| AC-1 layer overview 生成 portal | 满足 | `ua-cards-model.test.ts` 覆盖 `portal:layer:Web App` |
| AC-2 portal 虚线边连接本层 package | 满足 | 单测覆盖 `pkg:pkg/rag -> portal:layer:Web App` |
| AC-3 点击 portal 进入目标 layer | 满足 | `ua-cards-navigation-history.test.ts` 覆盖 |
| AC-4 不污染 node history | 满足 | 同一测试断言 history 为空 |
| AC-5 3000 真实页面可用 | 满足 | Puppeteer live 验证 console error 0 |

## 验证结果

- Targeted tests: 5 files / 23 tests passed。
- Build: `npm run build` passed，仅有既有 lint warning。
- Deploy: frontend 已部署到 3000。
- Live: Cards 页面和 layer 交互冒烟通过，portal-like nodes 7，console error 0。

## 遗留问题

- UA `ContainerNode` 的 folder/community 聚合、展开和懒布局尚未完整对标；建议作为下一轮 structural parity 切片推进。
