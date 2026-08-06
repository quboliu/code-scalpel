# 04 验证记录

## 静态检查

- `git diff --check`：通过，无空白错误。

## 自动化测试

- `cd web/app && npm run test -- ua-cards-export-menu ua-cards-command-registry ua-cards-shortcut-registry`：通过，3 个测试文件、12 个测试通过。

覆盖点：

- CSV escaping。
- overview JSON payload。
- nodes/edges CSV。
- current graph JSON 的 nodes/edges/viewport sanitize。
- clean SVG 的 bounding box、曲线边、XML escaping。

## 构建

- `cd web/app && NEXT_TELEMETRY_DISABLED=1 npm run build`：通过。
- `docker compose -f deployments/docker-compose.yml build frontend`：通过；仍有既有 Node engine / npm audit / React hook lint warning，非本切片新增阻塞。

## 部署

- `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend`：通过。
- `curl -I http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`：返回 `HTTP/1.1 200 OK`。

## 症状级验证

使用 `frontend-verify` 在真实 3000 页面验证：

- ExportMenu 可打开。
- 菜单包含 6 个导出项：
  - 当前图 PNG
  - 当前图 SVG
  - 当前视图 JSON
  - 概览 JSON
  - 节点 CSV
  - 边 CSV
- 拦截前端 Blob，验证 `code-scalpel-cards-graph.json` 内容包含 `viewport`。
- 拦截前端 Blob，验证 `code-scalpel-cards-graph.svg` 内容包含 `<svg`。
- Console errors：0。
- 干净截图：`/tmp/ua-cards-export-menu-clean.png`。

验证中间发现一次脚本问题：Puppeteer 鼠标点击没有命中 header 右侧 Export 按钮；改为派发同一个 DOM click 事件后验证通过。另发现 onboarding dismiss key 应为 `ua-cards-onboarding-dismissed`，已用正确 key 重新截图。
