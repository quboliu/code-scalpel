# 05 交付总结

- **task-id**：202607071320-cards-i18n-unification
- **状态**：代码级闭环，未触碰 `:3000` 正式前端服务。

## 变更说明

1. **Cards i18n 生产 adapter 收口**：`lib/locales.ts` 现在只负责从全局 `messages/{locale}.json` 的 `cards` namespace 构建 `CardsLocale`，移除动态 `require`、旧 localStorage helper 和测试专用 `getCardsLocale()`；
2. **Cards 测试 fixture 独立**：新增 `src/__tests__/codesets/helpers/cardsLocale.ts`，静态导入六语 messages，并给 Cards 测试提供 `getCardsLocale()`；
3. **计数函数行为保持**：adapter 支持 `|` 分隔的计数模板，恢复英文单复数和俄文 one/few/many 复数规则；
4. **测试迁移**：Cards 测试从生产 locale 模块改为测试 helper；页面级测试补 i18n hooks mock；
5. **文档闭环**：新增本任务 01-05 文档，并继续维护根 `commands.md`。

## 影响范围

- 影响 Cards 视图语言切换和测试 fixture；
- 不改后端接口；
- 不改 Cards UI 信息架构；
- 不改变 `/codesets/[id]/graph?view=cards` 路由。

## 验证结论

- `npm run lint` 通过；
- `npm run typecheck` 通过；
- `npm run test` 通过：109 files / 541 tests；
- `NEXT_TELEMETRY_DISABLED=1 npm run build` 通过。

## 后续建议

- 下一轮可继续 Cards UA 矩阵里的 Theme/Keyboard/Export/Diff 或 Relationship Info Panel；
- 若要做症状级浏览器验证 / 部署，请明确授权触碰 `:3000` 或提供隔离端口。
