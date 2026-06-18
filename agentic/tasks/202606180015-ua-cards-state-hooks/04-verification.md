# 04 部署与验证

## 文档信息

- Task ID: 202606180015-ua-cards-state-hooks
- 需求标题: Cards 视图交互状态层拆分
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
| Cards 页面 | 节点、边、搜索、筛选、路径弹窗可用 | 节点和边渲染，搜索存在，筛选面板可打开且 Escape 可关闭，路径弹窗可打开且 Escape 可关闭 | 通过 |
| 代码查看 | 选中文件后可打开代码查看 | 通过节点 drill 到文件，点击「打开代码」后代码查看 dock 出现 | 通过 |
| 快捷键 | `?` 打开帮助，Escape 关闭浮层 | `?` 打开 onboarding，Escape 关闭 onboarding | 通过 |
| Map/Cards 切换 | 可切换且 console error 为 0 | 从 Cards 点击「地图」后 URL 回到 `/graph`，MapLibre canvas 出现 | 通过 |

## 4. 部署步骤记录

1. 执行 `docker compose -f deployments/docker-compose.yml build frontend` 构建 `code-scalpel:latest`。
2. 执行 `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend` 重建并启动 `codescalpel-frontend`。
3. 执行 `docker compose -f deployments/docker-compose.yml ps frontend`，确认容器 `Up`，端口为 `0.0.0.0:3000->3000/tcp`。
4. 执行 `curl -I --max-time 10 http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`，确认 HTTP 200。

## 5. 验证证据

- 本地构建：`NEXT_TELEMETRY_DISABLED=1 npm run build` 通过。
- 测试：`npm run test -- ua-cards-model geojson-api` 通过。
- Docker 构建与部署：frontend 镜像构建通过，容器重建启动，HTTP 入口返回 200。
- 真实浏览器 Cards 状态冒烟：
  - `CARDS_STATE_HOOKS_SMOKE {"url":"http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards","dismissedOnboarding":true,"reactFlowNodes":1,"reactFlowEdges":5,"hasSearch":true,"hasFilterPanel":false,"hasPathFinder":false,"hasOnboarding":false,"hasCodeViewer":true}`
  - `CONSOLE_ERRORS: 0`
- 真实浏览器 Map 切换：
  - `CARDS_STATE_HOOKS_MAP_SWITCH {"url":"http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph","hasCardsSearch":false,"mapLibreCanvas":true}`
  - `CONSOLE_ERRORS: 0`
- 截图：`/tmp/ua-cards-state-hooks.png`，已确认代码查看 dock、文件信息侧栏和顶部工具栏正常。

## 6. 验证结论

本任务通过。Cards 交互状态 hooks 拆分没有破坏核心交互、代码查看、快捷键、Map/Cards 切换、构建和既有模型测试。3000 已部署新构建。
