# Cards PathFinder Coordination 验证

## 静态检查

- `rg` 复核：`CardsGraphView.tsx` 已无 `pendingPathReveal`、PathFinder source builder、`resolveSelectedPathNodeId` 直接调用；
- `useCardsWorkspaceState` 已不暴露 PathFinder pending reveal state；
- `useCardsPathFinderController` 的 reset effect 只依赖稳定 `resetPathFinderView` callback，不依赖 session object。

## 自动化验证

- `npm run typecheck`
  - 首次失败：测试 `focusedNodeId` initial props 推断为 `null` 窄类型；
  - 修正后通过。
- `npx vitest run src/__tests__/codesets/ua-cards-pathfinder-source-aware.test.tsx src/__tests__/codesets/ua-cards-pathfinder-feature.test.ts src/__tests__/codesets/ua-cards-workspace-state.test.tsx src/__tests__/codesets/ua-cards-parity-smoke.test.tsx`
  - 4 files / 23 tests 通过。
- `npx vitest run src/__tests__/codesets/ua-cards-*.test.ts src/__tests__/codesets/ua-cards-*.test.tsx`
  - 64 files / 308 tests 通过。
- `npm run lint`
  - 通过，仅既有非 Cards warning。
- `npm run test`
  - 113 files / 565 tests 通过。
- `NEXT_TELEMETRY_DISABLED=1 npm run build`
  - 通过，仅既有非 Cards warning。
