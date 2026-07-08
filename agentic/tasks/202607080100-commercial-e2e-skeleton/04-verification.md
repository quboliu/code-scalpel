# 04 验证 — commercial-e2e-skeleton

## 已跑命令

- `npm run typecheck`：通过。
- `E2E_BASE_URL=http://127.0.0.1:3002 E2E_API_BASE_URL=http://192.168.67.3:8000 npx playwright test e2e/commercial-smoke.spec.ts --project=chromium`：4/4 通过。
- `E2E_BASE_URL=http://127.0.0.1:3002 E2E_API_BASE_URL=http://192.168.67.3:8000 E2E_REQUIRE_MARKET_REFERENCE=1 npx playwright test e2e/commercial-smoke.spec.ts --project=chromium -g "diagram_paradigm"`：按预期失败，暴露当前真实后端没有 `diagram_paradigm` Market fixture。
- `npm run build`：通过；仅有既有 lint warnings。

## 运行方式

默认打部署前端：

```bash
E2E_BASE_URL=http://192.168.67.3:8000 npx playwright test e2e/commercial-smoke.spec.ts --project=chromium
```

本地验证当前前端代码，但 API 仍打真实后端：

```bash
npx next dev -H 127.0.0.1 -p 3002
E2E_BASE_URL=http://127.0.0.1:3002 E2E_API_BASE_URL=http://192.168.67.3:8000 npx playwright test e2e/commercial-smoke.spec.ts --project=chromium
```

reference ground truth 收紧门禁：

```bash
E2E_REQUIRE_MARKET_REFERENCE=1 E2E_BASE_URL=http://127.0.0.1:3002 E2E_API_BASE_URL=http://192.168.67.3:8000 npx playwright test e2e/commercial-smoke.spec.ts --project=chromium -g "diagram_paradigm"
```

## 结论

最小全栈验证骨架已可跑通 Market doc owner、Studio shell、Studio Space deep link、legacy `/workbench` alias。Market reference/borrow 的严格验证已在测试中留好 fail-closed 开关，但当前部署缺少 `diagram_paradigm` ground truth，已记录到 `docs/backend-requests.md`。
