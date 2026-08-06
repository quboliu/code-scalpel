# 04 验证记录

- **task-id**：202607071430-cards-search-projection

## 代码级验证

| 项 | 结果 |
| --- | --- |
| `npm run typecheck`（首次） | 失败：`cardsSearchProjection` 字段名 `hitIds` / `structuralHitIds` 漏改 |
| `npm run typecheck`（修正后） | 通过 |
| `npx vitest run src/__tests__/codesets/ua-cards-search-mode.test.ts src/__tests__/codesets/ua-cards-domain-search.test.ts src/__tests__/codesets/ua-cards-knowledge-search.test.ts src/__tests__/codesets/ua-cards-parity-smoke.test.tsx` | 通过：4 files / 13 tests |
| `npx vitest run src/__tests__/codesets/ua-cards-*.test.ts src/__tests__/codesets/ua-cards-*.test.tsx` | 通过：60 files / 285 tests |
| `npm run test` | 通过：109 files / 542 tests |
| `npm run lint` | 通过；仅既有 hooks deps / img / aria warning |
| `NEXT_TELEMETRY_DISABLED=1 npm run build` | 通过；仅既有 lint warning |

## 验证点

- 新增 `buildCardsSearchProjection()` 直接测试，覆盖 query normalize、structural results、structural hit IDs、knowledge/domain mode 清空；
- Cards parity smoke 继续覆盖搜索 reveal、语言切换、knowledge mode、path panel；
- 本轮只做纯函数 module 抽离，不改排序、limit、fuzzy/semantic 规则。

## 未执行项

- 未部署 / 重启 `:3000`：工作区约定要求不擅自触碰正式前端端口。
