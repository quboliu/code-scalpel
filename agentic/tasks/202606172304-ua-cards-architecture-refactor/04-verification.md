# 04 部署与验证

## 文档信息

- Task ID: 202606172304-ua-cards-architecture-refactor
- 需求标题: Cards 视图全量接入 Understand Anything 的架构重整
- 日期: 2026-06-17
- 执行人: Codex
- 部署环境: 本机 Docker Compose `frontend` 服务 / 3000

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 前端构建 | `NEXT_TELEMETRY_DISABLED=1 npm run build` | 通过 | 构建通过；仅出现仓库既有 lint warning |
| 前端构建（修复一次拆分遗漏后） | `NEXT_TELEMETRY_DISABLED=1 npm run build` | 通过 | 首次构建发现 `selectionLabel` 未导出，已改为 `cardsVisibleGraph` 的正式 interface |
| 前端构建（最终模块拆分后） | `NEXT_TELEMETRY_DISABLED=1 npm run build` | 通过 | Search / Filter / Path / Code / Sidebar 抽出后通过 |
| Docker frontend 镜像 | `docker compose -f deployments/docker-compose.yml build frontend` | 通过 | 镜像内 Next build 通过；`npm ci` 有既有 engine/audit warning |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Cards + GeoJSON | `npm run test -- ua-cards-model geojson-api` | 通过 | 2 个测试文件、2 个测试通过 |
| Cards + GeoJSON（最终模块拆分后） | `npm run test -- ua-cards-model geojson-api` | 通过 | 2 个测试文件、2 个测试通过 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| Cards 核心路径 | 构建阶段检查 Next app routes | 通过 | `/codesets/[id]/graph` 动态路由构建成功 |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| Cards 基础交互 | 搜索/筛选/路径/代码查看不回退 | React Flow 8 个节点、6 条边；搜索框、筛选面板、路径弹窗存在；console error 0 | 通过 |
| Map/Cards 切换 | 可切换且无 console error | 从 Cards 点击“地图”后 URL 回到 `/graph`，MapLibre canvas 存在；console error 0 | 通过 |

## 5. 部署步骤记录

1. `docker compose -f deployments/docker-compose.yml build frontend`
2. `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend`
3. `docker compose -f deployments/docker-compose.yml ps frontend`
4. `curl -I --max-time 10 http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`

## 6. 实际验证结果

### 6.1 成功项

- `CardsGraphView.tsx` 从 2125 行拆至 714 行，仍通过测试与生产构建。
- 可见图派生逻辑、节点本地化、Search、Filter、Path Finder、Code Viewer、Info Panels 已成为独立模块。
- UA 全量功能对照矩阵已落盘到 `06-ua-parity-matrix.md`。
- 3000 frontend 已部署新镜像。
- 真实浏览器验证 Cards 与 Map 切换均无 console error。

### 6.2 失败项

- 首次完整构建失败于 `selectionLabel` 未导出；根因是把搜索内部 helper 移到 `cardsVisibleGraph.ts` 后，概览面板仍需同一命名规则。已导出为正式 interface 并修复。

### 6.3 无法验证项

- 本切片不验证 UA 尚未接入的后续能力，例如 ThemePicker、完整 Export、Diff、LearnPanel、MobileLayout。

## 7. 验证证据

- Vitest: `2 passed (2)`。
- Next build: `Compiled successfully`，最终 `Generating static pages (34/34)`。
- Docker frontend build: `Image code-scalpel:latest Built`。
- HTTP: `/graph?view=cards` 返回 `200 OK`。
- 浏览器 Cards 冒烟: `reactFlowNodes=8`、`reactFlowEdges=6`、`hasSearch=true`、`hasFilterPanel=true`、`hasPathFinder=true`、`CONSOLE_ERRORS: 0`。
- 浏览器切换冒烟: `mapLibreCanvas=true`、`hasCardsSearch=false`、`CONSOLE_ERRORS: 0`。
- 截图: `/tmp/ua-cards-architecture-refactor.png`。

## 8. 验证结论

代码级验证、部署和症状级浏览器验证均通过。
