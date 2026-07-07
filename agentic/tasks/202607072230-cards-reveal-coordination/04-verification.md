# Cards Reveal Coordination 验证

## 静态检查

- `CardsGraphView.tsx` 不再直接 import `CardsSelection` / `CardsTourReference` / `shouldPromoteRevealToSymbolDetailLevel`；
- `CardsGraphView.tsx` 只消费 `useCardsRevealCoordinator()` 输出的 reveal actions；
- search reveal 内联分支已替换为 `revealSearchResult`。

## 自动化验证

- `npm run typecheck`
  - 首次失败：测试 fixture 的 `new Map()` 推断为 package selection 窄类型；
  - 修正为 `new Map<string, CardsSelection>()` 后通过。
- `npx vitest run src/__tests__/codesets/ua-cards-reveal-coordinator.test.tsx src/__tests__/codesets/ua-cards-search-mode.test.ts src/__tests__/codesets/ua-cards-pathfinder-source-aware.test.tsx src/__tests__/codesets/ua-cards-parity-smoke.test.tsx src/__tests__/codesets/ua-cards-domain-info-panel.test.tsx`
  - 5 files / 29 tests 通过。
- `npx vitest run src/__tests__/codesets/ua-cards-*.test.ts src/__tests__/codesets/ua-cards-*.test.tsx`
  - 65 files / 312 tests 通过。
- `npm run lint`
  - 通过，仅既有非 Cards warning。
- `npm run test`
  - 114 files / 569 tests 通过。
- `NEXT_TELEMETRY_DISABLED=1 npm run build`
  - 通过，仅既有非 Cards warning。
