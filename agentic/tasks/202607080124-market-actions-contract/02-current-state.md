# 现状

- `src/lib/api/types/market.ts` 手写 `MarketAsset` 没有 `actions/capabilities`。
- `src/components/market/MarketQuickLook.tsx` 通过 `runtime?.fork` / `runtime?.borrow` 推断按钮可见性。
- `src/app/(dashboard)/market/_components/use-market-assets.ts` 执行路径也只检查 runtime adapter。
- `openapi/openapi.yaml` 的 `MarketAssetResponse` 没有动作/能力字段。
- `e2e/commercial-smoke.spec.ts` 只检查图范式按钮出现，没有确认按钮来自后端契约。

## 风险

如果继续由前端推断，会出现“某种资产一注册 runtime 就自动出现按钮”的商业语义泄漏，后端无法统一治理 Market 资产的动作策略。
