# 03 方案设计

- **task-id**：202607071320-cards-i18n-unification

## 方案

采用“生产 adapter + 测试 fixture helper”分离：

1. `lib/locales.ts`
   - 只保留生产需要的 `CardsLocaleCode`、`CARDS_LOCALE_OPTIONS`、`CardsLocale`、`CardsLocaleMessages` 和 `buildCardsLocale()`；
   - 用 `messages/en.json` 的 `cards` namespace 推导基础类型，再覆盖六个运行时函数键；
   - 移除动态 `require` 和旧 localStorage helper。

2. `src/__tests__/codesets/helpers/cardsLocale.ts`
   - 静态导入六个 `messages/*.json`；
   - 暴露 `getCardsLocale(code)` 给现有 Cards 测试；
   - 新增六语 messages smoke，防止某个语言缺 `cards` namespace 或函数模板缺失。

3. 测试迁移
   - 把测试里的 `getCardsLocale` import 改到 helper；
   - 生产代码仍从 `lib/locales.ts` 只导入类型和 builder。

## 回滚

回滚本任务改动即可；无数据和接口变更。

## 验证

1. `npm run typecheck`；
2. `npm run test -- ua-cards cards-locale`（如 Vitest pattern 支持）；
3. 必要时补跑完整 `npm run test`。
