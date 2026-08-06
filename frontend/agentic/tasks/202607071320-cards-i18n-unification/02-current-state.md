# 02 现状分析

- **task-id**：202607071320-cards-i18n-unification

## 证据

- `npm run typecheck` 当前通过；
- 工作树已有 `messages/ja.json`、`messages/ko.json`、`messages/ru.json`、`messages/zh-TW.json` 未跟踪文件，六个 messages 文件均有 `cards` namespace；
- `CardsGraphPage.tsx` 已改为 `useI18n()` + `useMessages()`，并调用 `buildCardsLocale(messages.cards)`；
- `src/lib/preferences.ts` 已把 `LOCALES` 扩到六语；
- `lib/locales.ts` 大幅删减，但仍暴露 `getCardsLocale()`，内部通过动态 `require('../../../../../../../../messages/${code}.json')` 读取测试 fixture。

## 当前问题

1. **生产 adapter 混入测试 helper**：`getCardsLocale()` 只给 Vitest 用，却在生产模块导出；该模块被 client page import，动态 require 会扩大 bundle 和维护面；
2. **interface 过浅**：`CardsLocale = Record<string, any>` 让调用点失去类型信息，已经迫使 `CardsHelpOverlay`、`CardsOnboardingOverlay` 补局部显式参数类型；
3. **旧独立 locale helper 残留**：`CARDS_LOCALE_STORAGE_KEY`、`resolveCardsLocaleCode()`、`persistCardsLocaleCode()` 与全局 cookie 方案冲突，当前生产代码已不再需要；
4. **测试入口未收口**：几十个 Cards 测试仍直接从生产 locale 模块取 `getCardsLocale()`，需要迁移到测试 fixture helper。

## 约束

- 不回滚用户已有工作树改动；
- 不碰 `:3000` 服务；
- 搜索和编辑范围保持在 `code-scalpel` / `code-scalpel` 核心目录；
- 本轮只处理 Cards i18n 深模块，不扩大到 runtime config 或 OpenAPI 文档改动。
