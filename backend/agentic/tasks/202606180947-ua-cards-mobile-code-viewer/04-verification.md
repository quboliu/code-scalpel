# 验证记录

## 静态检查

- `npx tsc --noEmit`：通过。
- `npx vitest run src/__tests__/codesets/ua-cards-dashboard-shell.test.tsx`：通过，1 个测试文件 2 个用例通过。

## 构建

- `npm run build`：通过。Next.js production build 完成；存在仓库既有 lint warning，未阻断。

## 部署

- `docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend`：通过，`codescalpel-frontend` 已使用最新镜像启动。
- `docker compose -f deployments/docker-compose.yml ps frontend`：frontend 运行中，端口 `0.0.0.0:3000->3000/tcp`。
- `curl http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`：返回 `200`。

## 症状级验证

使用 `frontend-verify` 在真实 3000 页面以 `390x844` 移动端 viewport 打开 Cards 视图：

- 切换到 Files tab。
- 展开文件树并双击第一个文件。
- `ua-cards-code-viewer` 存在。
- `codeViewerModal` 存在。
- `codeViewerBackdrop` 存在。
- `codeViewerDock` 不存在。
- viewer rect 约为 `372x826`，modal rect 约为 `374x828`，覆盖小屏主体。
- `CONSOLE_ERRORS: 0`。
- 截图：`/tmp/ua-cards-mobile-code-viewer-modal.png`。
