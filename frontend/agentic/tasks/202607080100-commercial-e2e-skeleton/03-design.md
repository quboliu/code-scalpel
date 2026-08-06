# 03 设计 — commercial-e2e-skeleton

## Module

Module：frontend verification module。

Interface：`npx playwright test e2e/commercial-smoke.spec.ts`。调用者只需要提供 `E2E_BASE_URL` 指向已部署前端；测试通过 UI、同源 API、console 和 network 观察系统。

Seam：Playwright spec + helper。测试不 mock 核心后端，不绕过登录表单。

本地验证当前代码但不重建正式前端容器时，可额外提供 `E2E_API_BASE_URL`。Playwright 会把浏览器发出的同源 `/api/v1/**` 请求转发到该真实后端；产品代码仍走同源路径，后端仍是真实 endpoint。

## 验证流

1. Market doc owner：访问 `/market?type=doc`，读取页面真实触发的 `/api/v1/market/assets` 响应，断言 doc card 的 `data-owner-id` 与响应 `owner_id` 一致。
2. Market fork/reference affordance：访问 `/market?type=diagram_paradigm`，打开 Quick Look，断言 fork 与 borrow/reference 按钮存在，并确认没有发出非 GET API 请求。
3. Studio Space deep link：登录后从 `/api/v1/projects` 和 `/api/v1/projects/:id/space/tree` 找真实文件，打开 `/studio?space=<projectId>&path=<path>`，断言 Studio shell、space switcher 和 selected path 对齐。
4. legacy alias：打开 `/workbench`，断言最终落到 `/studio` 且 Studio shell 非空。

## 诊断策略

- `attachCommercialDiagnostics` 捕获 browser console error、pageerror、API `>=400` 响应和非 GET API 请求。
- 常规页面验证要求 console/page/API failure 为零。
- fork/reference 流只验证 affordance，不点击写动作；若出现非 GET API 请求则失败。
- 当前 endpoint 没有 `diagram_paradigm` ground truth 时，默认记录 `fixture-gap` 并通过；设置 `E2E_REQUIRE_MARKET_REFERENCE=1` 后会 fail closed。

## 测试属性

- `market-asset-card`：记录 `data-asset-kind`、`data-asset-id`、`data-owner-id`。
- `studio-shell`：记录当前 scope 与 project id。
- `studio-selected-path`：记录当前选中文件 id/path。
- `studio-tree-node`：记录节点 id/kind/selected，供后续扩展使用。
