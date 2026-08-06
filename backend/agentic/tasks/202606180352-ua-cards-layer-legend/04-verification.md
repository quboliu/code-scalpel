# 04 验证记录

## 静态检查

- `git diff --check`：通过。

## 单元测试

- `cd web/app && npm run test -- ua-cards-layer-legend ua-cards-model geojson-api`：通过。
- 覆盖：
  - 总览展示 layer 数量和 layer item。
  - active layer 排第一并高亮，非 active layer 弱化。
  - layer 数量较多时收纳为 `+N 层`。
  - Cards model 和 geojson API 相关既有回归。

## 构建

- `cd web/app && NEXT_TELEMETRY_DISABLED=1 npm run build`：通过。
- 构建中存在仓库既有 React hook / a11y / img lint warning，本切片没有新增构建错误。

## 部署

- `docker compose -f deployments/docker-compose.yml build frontend && docker compose -f deployments/docker-compose.yml up -d --no-deps frontend`：通过。
- `docker compose -f deployments/docker-compose.yml ps frontend`：`codescalpel-frontend` 为 `Up`，端口 `0.0.0.0:3000->3000/tcp`。
- `curl -I http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`：返回 `HTTP/1.1 200 OK`。

## 真实浏览器冒烟

- 使用 `frontend-verify` Puppeteer harness 访问真实 `http://192.168.67.3:3000`。
- Cards 总览：
  - legend 文案包含 `8 层`、前三个 layer 和 `+5 层`。
  - legend item 数量为 3。
  - 可见节点数量为 8。
  - legend 与 `.react-flow__node` 重叠数为 0。
- 进入第一个 layer 后：
  - active item 数量为 1。
  - dimmed item 数量为 2。
  - 可见节点数量为 22。
  - legend 与 `.react-flow__node` 重叠数为 0。
- 切回 `view=map` 页面仍可加载。
- `CONSOLE_ERRORS: 0`。
- 截图：
  - `/tmp/ua-cards-layer-legend-final.png`
  - `/tmp/ua-cards-layer-legend-final-active.png`
