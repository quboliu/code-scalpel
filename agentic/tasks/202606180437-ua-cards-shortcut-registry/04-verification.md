# 04 验证记录

## 静态检查

- `git diff --check`：通过，无空白错误。

## 自动化测试

- `cd web/app && npm run test -- ua-cards-shortcut-registry ua-cards-dashboard-shell ua-cards-model geojson-api`：
  - 首次执行发现 `isContentEditable` 在 jsdom 中没有默认真值，测试期望不严谨；已改为显式定义测试属性，并让实现返回稳定 boolean。
  - 复跑通过，4 个测试文件、10 个测试通过。

## 构建

- `cd web/app && NEXT_TELEMETRY_DISABLED=1 npm run build`：通过。
- `docker compose -f deployments/docker-compose.yml build frontend`：通过；仍有既有 Node engine / npm audit / React hook lint warning，非本切片新增阻塞。

## 部署

- `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend`：通过。
- `curl -I http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`：返回 `HTTP/1.1 200 OK`。

## 症状级验证

使用 `frontend-verify` 在真实 3000 页面验证：

- 页面 `ua-cards-dashboard-shell` 存在。
- React Flow 节点数 8，边数 6。
- `/` 可把焦点放到 `ua-cards-search-input`。
- `Ctrl + K` 可打开 `ua-cards-command-palette`，命令面板展示 `/` 与 `?` 快捷键提示。
- `?` 可打开 `ua-cards-help-overlay`，帮助面板展示“打开命令面板”“聚焦搜索框”“打开本帮助面板”“关闭打开的面板”与 `Ctrl + K`。
- `Escape` 可关闭命令面板和帮助面板。
- Console errors：0。
- 截图：`/tmp/ua-cards-shortcut-registry.png`。

验证中间发现一次脚本误判：搜索输入框本来常驻 DOM，`Escape` 只关闭搜索状态，不会移除输入节点；已改为用焦点和面板显隐作为断言。另一次验证确认 UA 原项目在输入框内会屏蔽非 Escape 全局快捷键，因此 Cards 当前行为与 UA 保持一致。
