# 01 需求分析

- **task-id**：202607071320-cards-i18n-unification
- **级别**：A（前端 Cards 模块重构，影响 i18n、测试和用户语言偏好）
- **来源**：最新 Cards UA 架构对照矩阵的 i18n 后续项；当前工作树已有 Cards locale 合并半成品。

## 背景

Cards 视图原先维护独立 `lib/locales*.ts` 文案树，并通过本地状态和 `localStorage` 切换语言；全局应用已经使用 `next-intl`、`messages/*.json` 与 `cs_lang` cookie。两套语言系统导致文案重复、语言偏好不一致，也让 Cards 模块继续保留独立浅 interface。

当前工作树已开始删除 Cards 本地 locale 文件，并把六语文案迁入 `messages/*.json`，但 `lib/locales.ts` 仍混有生产 adapter、测试专用动态 `require`、宽泛 `any` 类型和旧 localStorage helper。

## 目标

1. Cards 语言事实源统一到全局 `next-intl` messages；
2. `CardsLocale` interface 保持对现有 Cards 组件的高杠杆 prop-drill 兼容，同时移除生产路径中的测试 helper 和动态 require；
3. 全局 locale 列表支持 `en`、`zh`、`ja`、`ko`、`ru`、`zh-TW`，Cards 语言切换写入同一 `cs_lang` cookie；
4. 补齐测试 helper 和覆盖，确保六语 messages 的 Cards namespace 可构建成运行时 locale。

## 非目标

- 不重做 Cards UI；
- 不引入新的 i18n library；
- 不改后端接口；
- 不处理非 Cards 模块的文案翻译质量。

## 验收标准

1. `npm run typecheck` 通过；
2. Cards 相关 Vitest 通过；
3. 新增/调整测试证明 `buildCardsLocale()` 可把 `{count}` 模板包装为函数，且六语 messages 都包含 Cards namespace；
4. 生产 `lib/locales.ts` 不再包含动态 JSON require 或测试专用 helper；
5. `commands.md`、需求、现状、设计、验证、交付文档齐全。
