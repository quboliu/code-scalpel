# 05 交付 — commercial-e2e-skeleton

## 交付内容

- 新增 `e2e/commercial-smoke.spec.ts`：Market doc owner、Market diagram_paradigm affordance、Studio Space deep link、legacy `/workbench` alias。
- 新增 `e2e/helpers/commercial.ts`：console/page/API 诊断、非 GET API 写请求记录、`E2E_API_BASE_URL` 本地真实后端代理。
- 增加稳定测试属性：
  - `market-asset-card`
  - `studio-shell`
  - `studio-selected-path`
  - `studio-tree-node`
- 更新 `docs/backend-requests.md`：记录 `diagram_paradigm` Market fixture gap。

## 风险

- `data-testid` / `data-*` 不改变可见 UI，但会成为测试 Interface；后续重构需同步 e2e。
- 本地代理只用于验证当前代码打真实后端；正式 deployed endpoint 仍应走同源 Caddy `/api/v1`。
- reference 严格验证当前会失败，原因是后端部署数据缺少 `diagram_paradigm` Market ground truth。

## 回滚

删除新增 e2e helper/spec，移除新增测试属性和任务文档即可，不影响 runtime 行为。
