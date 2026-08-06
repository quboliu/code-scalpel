# 04 验证记录

## 静态检查

- `git diff --check`：通过。

## 单元测试

- `cd web/app && npm run test -- ua-cards-dashboard-shell ua-cards-layer-legend ua-cards-model geojson-api`：通过。
- 结果：4 个测试文件、8 个测试通过。
- 覆盖：
  - `CardsDashboardShell` slot 顺序、theme 属性和主区结构。
  - `useCardsDashboardChrome` 的 help / command / export open-close 状态和 theme 持久化。
  - LayerLegend 回归。
  - Cards model / GeoJSON API 回归。

## 构建

- `cd web/app && NEXT_TELEMETRY_DISABLED=1 npm run build`：通过。
- 第一次构建出现本切片新增的 `setExportMenuOpen` hook dependency warning；已补依赖后重跑。
- 最终构建只剩仓库既有 React hook / a11y / img warning，本切片没有新增 warning。

## 部署

- `docker compose -f deployments/docker-compose.yml build frontend && docker compose -f deployments/docker-compose.yml up -d --no-deps frontend`：通过。
- `docker compose -f deployments/docker-compose.yml ps frontend`：`codescalpel-frontend` 为 `Up`，端口 `0.0.0.0:3000->3000/tcp`。
- `curl -I http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`：返回 `HTTP/1.1 200 OK`。

## 真实浏览器冒烟

- 使用 `frontend-verify` Puppeteer harness 访问真实 `http://192.168.67.3:3000`。
- 第一次脚本失败：`page.evaluate` 中误用 `arguments`，属于验证脚本错误，不是页面症状。
- 修正脚本后验证通过：
  - `ua-cards-dashboard-shell` 存在，theme 初始为 `dark`。
  - `ua-cards-dashboard-main` 存在。
  - React Flow 节点 8 个、边 6 条。
  - 搜索框存在，中文 placeholder 正确。
  - Command Palette 可打开且输入框存在。
  - Help Overlay 可打开。
  - Export Menu 可打开且 Overview JSON 项存在。
  - Path Finder 的 from / to / find 控件存在。
  - Theme Menu 可切到 `light`，shell `data-theme` 和 localStorage 同步为 `light`。
  - Files tab 可选择文件，Info Panel 的打开代码入口可触发 Code Viewer。
  - 切回 `view=map` 后 Cards shell 消失，Map 页面可加载。
  - `CONSOLE_ERRORS: 0`。
- 截图：`/tmp/ua-cards-dashboard-shell.png`。
