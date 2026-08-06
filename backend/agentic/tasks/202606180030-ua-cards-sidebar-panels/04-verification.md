# 04 部署与验证

## 文档信息

- Task ID: 202606180030-ua-cards-sidebar-panels
- 需求标题: Cards 视图侧栏面板模块化与 Info/Files tabs
- 日期: 2026-06-18
- 执行人: Codex
- 部署环境: live frontend `http://192.168.67.3:3000`

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 前端构建 | `NEXT_TELEMETRY_DISABLED=1 npm run build` | 通过 | 仅出现仓库既有 lint warning |
| Docker frontend 镜像 | `docker compose -f deployments/docker-compose.yml build frontend` | 通过 | 构建过程中出现既有 Node 18 engine warning 与 npm audit 提示，未阻塞 |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Cards + GeoJSON | `npm run test -- ua-cards-model geojson-api` | 通过 | 2 个测试文件、2 个测试通过 |

## 3. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| Info / Files tabs | tabs 可见且可切换 | 右侧栏出现「信息 / 文件」tabs，Files tab 可打开文件列表 | 通过 |
| 文件定位 | Files tab 点击文件后展示文件详情 | Files tab 有 483 个文件按钮，点击首个文件后自动回到 Info 并展示文件详情 | 通过 |
| 代码查看 | 文件详情打开代码查看 | 点击「打开代码」后代码查看 dock 出现 | 通过 |
| Map/Cards 切换 | 切换正常且 console error 为 0 | 从 Cards 点击「地图」后 URL 回到 `/graph`，MapLibre canvas 出现 | 通过 |

## 4. 部署步骤记录

1. 执行 `docker compose -f deployments/docker-compose.yml build frontend` 构建 `code-scalpel:latest`。
2. 执行 `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend` 重建并启动 `codescalpel-frontend`。
3. 执行 `docker compose -f deployments/docker-compose.yml ps frontend`，确认容器 `Up`，端口为 `0.0.0.0:3000->3000/tcp`。
4. 执行 `curl -I --max-time 10 http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`，确认 HTTP 200。

## 5. 验证证据

- 本地构建：`NEXT_TELEMETRY_DISABLED=1 npm run build` 通过。
- 测试：`npm run test -- ua-cards-model geojson-api` 通过。
- Docker 构建与部署：frontend 镜像构建通过，容器重建启动，HTTP 入口返回 200。
- 真实浏览器 Sidebar tabs 冒烟：
  - `CARDS_SIDEBAR_TABS_SMOKE {"url":"http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards","fileCount":483,"infoTabSelected":"true","filesTabSelected":"false","hasFilesPanel":false,"hasCodeViewer":true,"reactFlowNodes":4}`
  - `CONSOLE_ERRORS: 0`
- 真实浏览器 Map 切换：
  - `CARDS_SIDEBAR_MAP_SWITCH {"url":"http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph","hasSidebarTabs":false,"mapLibreCanvas":true}`
  - `CONSOLE_ERRORS: 0`
- 截图：`/tmp/ua-cards-sidebar-tabs.png`，已确认右侧栏「信息 / 文件」tabs、文件详情和代码查看 dock 正常。

## 6. 验证结论

本任务通过。Cards 侧栏已对齐 UA 的 Info/Files tabs 结构，文件列表、文件定位、代码查看、Map/Cards 切换均通过真实浏览器验证。3000 已部署新构建。
