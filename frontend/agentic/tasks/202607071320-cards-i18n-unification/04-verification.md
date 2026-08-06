# 04 验证记录

- **task-id**：202607071320-cards-i18n-unification

## 代码级验证

| 项 | 结果 |
| --- | --- |
| `npm run typecheck`（改前探测） | 通过 |
| `npm run typecheck`（adapter 类型收口后） | 先失败，原因是 `cardsVisibleGraph` fallback locale 被完整 `CardsLocale` 约束；收窄 `SearchLocale` 后通过 |
| `npx vitest run src/__tests__/codesets/ua-cards-locale-adapter.test.ts` | 先失败，发现英文 `1 files` 行为回退；恢复英文/俄文计数模板后通过（3 tests） |
| `npx vitest run src/__tests__/codesets/ua-cards-code-source-fallback.test.tsx` | 先失败，原因是测试直接渲染 `CardsGraphPage` 但缺全局 i18n hooks；补测试 mock 后通过（4 tests） |
| `npx vitest run src/__tests__/codesets/ua-cards-*.test.ts src/__tests__/codesets/ua-cards-*.test.tsx` | 通过：60 files / 284 tests |
| `npm run lint` | 通过；仅既有 hooks deps / img / aria warning |
| `npm run test` | 通过：109 files / 541 tests |
| `NEXT_TELEMETRY_DISABLED=1 npm run build` | 通过；仅既有 lint warning |

## 行为回归证据

- 新增 `ua-cards-locale-adapter.test.ts` 证明六语 `cards` namespace 都可构建为 `CardsLocale`；
- 英文计数恢复旧行为：`1 file` / `2 files`、`1 fatal issue` / `3 fatal issues`、`1 layer`；
- 俄文计数恢复旧行为：`1 файл` / `2 файла` / `5 файлов` / `11 файлов` / `21 слой`；
- 生产 `lib/locales.ts` 不再导出测试用 `getCardsLocale()`，测试统一通过 `src/__tests__/codesets/helpers/cardsLocale.ts` 取 fixture。

## 未执行项

- 未部署 / 重启 `:3000`：工作区铁律要求 `:3000` 归正式前端，不要停 / 起 / 改 3000 服务，除非用户明确点名。本轮未获得明确部署授权，因此只做代码级验证和生产 build。
