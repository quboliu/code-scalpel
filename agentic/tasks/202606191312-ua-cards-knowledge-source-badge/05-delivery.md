# 05 交付总结

本任务完成 Cards Knowledge 数据源来源标识。`CardsGraphPage` 现在保留 `fetchOptionalCardsUaKnowledgeGraph` 返回的 `knowledgeSourceStatus`，并传入 `CardsGraphView`；`CardsGraphView` 通过 `buildCardsKnowledgeSourceBadge` 根据 status 与 graph stats 生成 badge model，在 Knowledge canvas 右下角显示 `UA native`、`Projected fallback` 或 `Degraded fallback`。异常 source 仍保留原有 WarningBanner issues，missing/no content/not implemented 以 fallback badge 告知用户，不阻断首屏。

实施范围包括 `cardsKnowledgeSourceBadge.ts` helper、`CardsGraphPage.tsx` status 透传、`CardsGraphView.tsx` badge 渲染、`locales.ts` 中英文文案、`cards.module.css` 样式，以及 `ua-cards-knowledge-source-badge.test.ts` focused tests。验证已完成：focused tests 3/3 通过，`npm run build` 通过，前端已部署到 3000，桌面与移动端真实浏览器冒烟通过。针对性 live 验证确认当前项目 Knowledge badge 为 `tone=native`，文案包含 `UA native` 与 `2148 节点 / 4593 边`，console error 为 `0`。本任务闭环。

后续边界：本轮只做 source provenance UI，不处理后端 full-response cache、singleflight、版本键和 payload budget。
