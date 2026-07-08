# 交付

## 前端变更

- `openapi/openapi.yaml`：`MarketAssetResponse` 增加 `actions/capabilities` 必填数组。
- `src/lib/api-types.gen.ts`：由 OpenAPI 重新生成。
- `src/lib/api/types/market.ts`：新增动作/能力类型与 `hasMarketAssetAction`。
- `src/components/market/MarketQuickLook.tsx`：按钮显示同时依赖后端动作契约和 runtime adapter。
- `src/app/(dashboard)/market/_components/use-market-assets.ts`：执行路径增加动作契约门禁。
- `src/__tests__/components/market-quicklook-actions.test.tsx`：覆盖 contract-driven UI。
- `e2e/commercial-smoke.spec.ts`：商业路径增加后端动作/能力字段断言。

## 后续

后端部署后，运行商业 e2e 的 `diagram_paradigm` 用例，确认真实页面按钮来自真实响应。
