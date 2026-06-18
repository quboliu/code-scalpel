# 验证记录

## 静态检查

- `npm run lint`：通过；存在仓库既有 React hooks / a11y 警告，本次 Cards 改动没有新增 lint error。
- `npx tsc --noEmit`：第一次失败：
  - `CardsProjectOverviewPanel.tsx` 使用 `for...of model.nodeToSelection.entries()`，当前 tsconfig target 下不允许直接遍历 Map iterator。
  - `ua-cards-dashboard-shell.test.tsx` 测试 fixture 未补齐主题引擎新增 props，这是既有测试滞后。
- 修复后 `npx tsc --noEmit`：通过。
- `npx vitest run src/__tests__/codesets/ua-cards-dashboard-shell.test.tsx`：通过，2 个测试全部通过。
- `npm run build`：通过；存在仓库既有 lint warning。

## 部署验证

- 执行 `docker compose -f deployments/docker-compose.yml up -d --build frontend`。
- Compose 因 `frontend` 依赖链同时重建并 recreate 了 `server` 与 `decompiler`，最终三者均启动成功：
  - `codescalpel-frontend`：Up，监听 `0.0.0.0:3000->3000/tcp`
  - `codescalpel-server`：Up healthy，监听 `0.0.0.0:8080->8080/tcp`
  - `codescalpel-decompiler`：Up healthy，监听 `0.0.0.0:8090->8090/tcp`
- `curl http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`：HTTP 200。

## 浏览器症状验证

使用 `frontend-verify` 对真实 3000 页面验证：

- 地址：`http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
- 验证结果：
  - DOM 中出现 `文件类别`、`语言`、`复杂度分布`。
  - 复杂度分布出现 `简单`、`中等`、`复杂`。
  - `CONSOLE_ERRORS: 0`。
- 截图：
  - `/tmp/ua-cards-project-overview-insights.png`：首次截图被 onboarding 遮罩覆盖。
  - `/tmp/ua-cards-project-overview-insights-uncovered.png`：关闭 onboarding 后，右侧面板显示文件类别、语言、节点类型分布。
  - `/tmp/ua-cards-project-overview-complexity.png`：右侧面板滚动到复杂度分布，显示三列复杂度卡片。

## 结论

本次改动通过静态检查、相关单测、生产构建、部署和真实浏览器症状验证。
