# Cards Structural Projection 验证

## 静态检查

- `npm run typecheck`：通过。
- `npm run lint`：通过；剩余 warning 均为既有非 CardsGraphView warning。

## 单元测试

- `npx vitest run src/__tests__/codesets/ua-cards-structural-projection.test.ts src/__tests__/codesets/ua-cards-focus-mode.test.ts src/__tests__/codesets/ua-cards-edge-category-filters.test.ts src/__tests__/codesets/ua-cards-parity-smoke.test.tsx`：4 files / 13 tests 通过。
- `npx vitest run src/__tests__/codesets/ua-cards-*.test.ts src/__tests__/codesets/ua-cards-*.test.tsx`：64 files / 306 tests 通过。
- `npm run test`：113 files / 563 tests 通过。

## 构建

- `NEXT_TELEMETRY_DISABLED=1 npm run build`：通过。

## 诊断记录

首次聚焦测试中，`ua-cards-parity-smoke` 暴露 PathFinder 结果被清空。根因是 path highlight state 进入同一个 projection memo，导致 `source.nodes` identity 在找到路径后变化，PathFinder Modal 的 reset effect 立即清空结果。修正为 base projection 与 decoration projection 两段 Interface 后复跑通过。
