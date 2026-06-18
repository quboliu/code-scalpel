# 验证记录

## 静态检查

- `npm run lint`：通过；仍有仓库既有 React hooks / a11y warning。
- `npx tsc --noEmit`：通过。
- `npx vitest run src/__tests__/codesets/ua-cards-dashboard-shell.test.tsx`：通过，2 个测试全部通过。
- `npm run build`：通过；仍有仓库既有 warning。

## 部署验证

- `docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend`：成功，只重建并替换 `frontend`。
- `docker compose -f deployments/docker-compose.yml ps frontend`：`codescalpel-frontend` Up，监听 `0.0.0.0:3000->3000/tcp`。
- `curl http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`：HTTP 200。

## 浏览器症状验证

使用 `frontend-verify` 对真实 3000 页面验证：

- 真实点击路径：overview layer -> package -> file。
- file 身份卡出现，截图 `/tmp/ua-cards-node-info-file-identity.png`。
- 第一次继续找 symbol card 超时。原因是脚本点到的文件 `callgraph_json.go` 有 `6` 个符号但 `0` 个已渲染，符号被聚合到文件节点，当前画布不会出现 `.react-flow__node-symbol-card`。这是数据选择问题，不是身份卡渲染问题。
- 第二次使用搜索 `Analyze` 直接定位已渲染 symbol：
  - `NODE_SYMBOL_IDENTITY` 显示 `hasSourcePath=true`、`hasIncoming=true`、`hasOutgoing=true`。
  - `CONSOLE_ERRORS: 0`。
  - 截图 `/tmp/ua-cards-node-info-symbol-search-identity.png`。

## 结论

NodeInfo 身份卡通过静态检查、构建、部署和真实浏览器交互验证。file 与 symbol 两类高频点击路径已覆盖，console error 为 0。
