# 验证记录

## 静态检查

- `npx tsc --noEmit`：通过。
- `npm run lint`：通过。存在仓库既有 React Hook / a11y / img warning，未阻断。
- `npx vitest run src/__tests__/codesets/ua-cards-dashboard-shell.test.tsx`：首次失败，原因是 jsdom 环境没有 `window.matchMedia`；已在 `useCardsIsMobile` 中增加 `matchMedia` 不存在时返回 `false` 的兼容处理。
- `npx vitest run src/__tests__/codesets/ua-cards-dashboard-shell.test.tsx`：修复后通过，1 个测试文件 2 个用例通过。

## 构建

- `npm run build`：通过。Next.js production build 完成。
- 修正 drawer 宽度 CSS 后再次执行 `npm run build`：通过。

## 部署

- `docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend`：通过，`codescalpel-frontend` 使用最新镜像启动。
- `docker compose -f deployments/docker-compose.yml ps frontend`：frontend 运行中，端口 `0.0.0.0:3000->3000/tcp`。
- `curl http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`：返回 `200`。

## 症状级验证

使用 `frontend-verify` 在真实 3000 页面以 `390x844` 移动端 viewport 打开 Cards 视图：

- 初始状态：顶部菜单存在，底部导航存在，Graph pane active，Info / Files pane hidden。
- 点击 Files tab：Files pane active，文件面板 `ua-cards-sidebar-files-panel` 存在。
- 点击菜单：drawer 打开，等待过渡结束后 `x=0`、宽度 `343px`，包含 `概览` 与 `路径` 入口。
- 搜索 `Analyze` 并点击结果：自动切到 Info tab，Info pane active，节点身份卡存在。
- `CONSOLE_ERRORS: 0`。
- 截图：
  - `/tmp/ua-cards-mobile-layout-drawer.png`
  - `/tmp/ua-cards-mobile-layout-info.png`

补充说明：首次 drawer 截图看似只展开窄条，根因是验证脚本在 CSS transition 刚开始时立刻截图；等待 350ms 过渡结束后，computed rect 与截图均确认 drawer 正常展开。
