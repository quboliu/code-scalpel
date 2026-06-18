# 04 验证记录

## 构建

- 命令：`NEXT_TELEMETRY_DISABLED=1 npm run build`
- 目录：`web/app`
- 结果：通过。
- 备注：仍有既有 React Hook / a11y / `img` lint warning，本次改动未新增失败。

## 部署

- 命令：`docker compose -f deployments/docker-compose.yml build frontend && docker compose -f deployments/docker-compose.yml up -d --no-deps frontend`
- 结果：frontend 镜像构建成功，`codescalpel-frontend` 已重新创建并启动。
- 健康检查：`curl .../graph?view=cards` 返回 `200`；`codescalpel-server` 为 healthy。

## 真实浏览器验证

- 工具：`frontend-verify` / Puppeteer，访问真实 `http://192.168.67.3:3000`。
- 页面：`/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
- Overview 状态：
  - `ua-cards-layer-legend-item` 数量：`8`
  - layer 节点数量：`8`
- 点击 `Shared Packages` 后：
  - `ua-cards-layer-legend-item` 数量：`8`
  - active legend item 数量：`1`
  - dimmed legend item 数量：`7`
  - breadcrumb：`项目概览›Shared Packages(按 Esc 返回)`
- Console errors：`0`
- 截图：`/tmp/ua-cards-layer-legend-full.png`

## 结论

通过。Cards layer legend 已从折叠展示改为全量展示，并保持 layer-detail 下 active/dimmed 状态。
