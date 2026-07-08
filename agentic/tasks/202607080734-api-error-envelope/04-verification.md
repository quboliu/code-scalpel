# TODO-022 前端验证

## 自动化验证

- `npx vitest run src/__tests__/lib/api.test.ts src/__tests__/app/auth-bff-routes.test.ts`：通过，覆盖 `ApiError` envelope 解析、legacy fallback、auth BFF header/body 透传。
- `npm run typecheck`：通过。
- `npm run test`：118 个测试文件、599 个测试通过。
- `npm run build`：通过；只有既有 lint warning。

## 运行验证

- 临时 `npm run dev -- -p 3002`，不触碰正式 `:3000`。
- `curl -sS -i -H 'X-Request-Id: req-bff-12345678' http://127.0.0.1:3002/api/cs/projects`：无 session 的 BFF 401 返回统一 envelope：
  - header: `x-request-id: req-bff-12345678`
  - header: `x-trace-id: req-bff-12345678`
  - body code: `unauthorized`
  - body message: `unauthenticated`
- 按 PID 停止临时 `:3002`，确认端口释放。
