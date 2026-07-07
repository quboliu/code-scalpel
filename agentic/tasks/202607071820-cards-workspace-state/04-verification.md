# Cards Workspace State 验证

## 静态检查

- `npm run typecheck`：通过。
- `npm run lint`：通过；剩余 warning 均为既有非 CardsGraphView warning。

## 单元测试

- `npx vitest run src/__tests__/codesets/ua-cards-workspace-state.test.tsx src/__tests__/codesets/ua-cards-parity-smoke.test.tsx src/__tests__/codesets/ua-cards-dashboard-shell.test.tsx`：3 files / 11 tests 通过。
- `npx vitest run src/__tests__/codesets/ua-cards-*.test.ts src/__tests__/codesets/ua-cards-*.test.tsx`：62 files / 298 tests 通过。
- `npm run test`：111 files / 555 tests 通过。

## 构建

- `NEXT_TELEMETRY_DISABLED=1 npm run build`：通过。

## 诊断记录

一次 `npm run test` 与 `next build` 并行执行时，非 Cards 测试 `composer-browse-modal.test.tsx` 出现文本数量断言波动。随后单独复跑该测试通过，再单独复跑全量测试通过；未发现与本切片相关的稳定失败。
