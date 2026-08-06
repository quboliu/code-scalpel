# 04 部署与验证

## 文档信息

- Task ID: 202606172345-ua-cards-shell-state
- 需求标题: Cards 视图 UA Shell 与画布外壳继续拆分
- 日期: 2026-06-17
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
| Cards 页面 | React Flow、搜索、筛选、路径弹窗可用 | `reactFlowNodes=8`、`reactFlowEdges=6`、搜索、筛选面板、路径弹窗均存在，console error 为 0 | 通过 |
| Map/Cards 切换 | 可切换且 console error 为 0 | 从 `?view=cards` 点击「地图」后 URL 回到 `/graph`，MapLibre canvas 出现，Cards 搜索消失，console error 为 0 | 通过 |

## 4. 部署步骤记录

1. 执行 `docker compose -f deployments/docker-compose.yml build frontend` 构建 `code-scalpel:latest`。
2. 执行 `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend` 重建并启动 `codescalpel-frontend`。
3. 执行 `docker compose -f deployments/docker-compose.yml ps frontend`，确认容器 `Up`，端口为 `0.0.0.0:3000->3000/tcp`。
4. 执行 `curl -I --max-time 10 http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`，确认 HTTP 200。

## 5. 验证证据

- 本地构建：`NEXT_TELEMETRY_DISABLED=1 npm run build` 通过。
- 测试：`npm run test -- ua-cards-model geojson-api` 通过。
- Docker 构建与部署：frontend 镜像构建通过，容器重建启动，HTTP 入口返回 200。
- 真实浏览器 Cards 冒烟：
  - `CARDS_SHELL_SMOKE {"url":"http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards","dismissedOnboarding":true,"reactFlowNodes":8,"reactFlowEdges":6,"hasSearch":true,"hasFilterPanel":true,"hasPathFinder":true}`
  - `CONSOLE_ERRORS: 0`
- 真实浏览器 Map 切换：
  - `MAP_SWITCH_SMOKE {"url":"http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph","hasCardsSearch":false,"mapLibreCanvas":true}`
  - `CONSOLE_ERRORS: 0`
- 截图：`/tmp/ua-cards-shell-state.png`，已确认路径弹窗覆盖在 Cards 画布上，背景节点和信息栏仍可见。
- 失败验证记录：
  - 第一次浏览器脚本未先关闭 onboarding，点击被覆盖层拦截。
  - 第二次浏览器脚本把 Node 侧变量直接放进 `page.evaluate`，属于验证脚本错误。
  - 以上两个失败点均已修正并重跑通过。

## 6. 验证结论

本任务通过。Cards 外壳拆分没有破坏核心交互、Map/Cards 入口切换、构建和既有模型测试。3000 已部署新构建。
