# Cards Layer Container Expansion 验证

## 静态检查

- `npm run typecheck`：通过。
- `npm run lint`：通过；剩余 warning 均为既有非 CardsGraphView warning。

## 单元测试

- `npx vitest run src/__tests__/codesets/ua-cards-layer-container-expansion.test.tsx src/__tests__/codesets/ua-cards-workspace-state.test.tsx src/__tests__/codesets/ua-cards-layer-containers.test.ts src/__tests__/codesets/ua-cards-container-viewport.test.ts src/__tests__/codesets/ua-cards-container-search.test.ts`：5 files / 23 tests 通过。
- `npx vitest run src/__tests__/codesets/ua-cards-*.test.ts src/__tests__/codesets/ua-cards-*.test.tsx`：63 files / 303 tests 通过。
- `npm run test`：112 files / 560 tests 通过。

## 构建

- `NEXT_TELEMETRY_DISABLED=1 npm run build`：通过。

## 说明

- 本切片没有启动、停止或重启正式前端 `:3000`。
- 新增测试只覆盖 expansion 行为状态机；container layout 和 edge projection 继续由既有测试覆盖。
