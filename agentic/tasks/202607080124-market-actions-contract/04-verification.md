# 验证

- `npm run gen:api`：通过。
- `npm run typecheck`：通过。
- `npx vitest run src/__tests__/components/market-quicklook-actions.test.tsx`：通过，2 个测试。
- `npm run build`：通过；只有既有 lint warnings。
- `curl http://192.168.67.3:8000/api/v1/market/assets?...`：未登录为 401，符合 JWT 要求。
- 后端部署后，edge API 登录验证 `doc` 返回 `actions=["view","fork"]` 与 `capabilities=["versioned","has_published_snapshot"]`。
- 本地前端 `http://127.0.0.1:3002` + 真实 edge API `http://192.168.67.3:8000` 运行 Playwright：`Market doc asset 使用真实响应 owner_id 绑定渲染卡片` 通过，确认 doc Quick-look 显示 fork 且不显示 borrow。

## 未完成验证

当前部署库里 `diagram_paradigm` Market 资产数为 0，因此无法在真实部署数据上验证图范式 fork/borrow/reference 按钮；测试库和商业 e2e 已保留该断言，等 fixture 出现后会自动执行。
