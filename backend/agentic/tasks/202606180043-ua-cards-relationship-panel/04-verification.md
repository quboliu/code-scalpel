# 04 部署与验证

## 文档信息

- Task ID: 202606180043-ua-cards-relationship-panel
- 需求标题: Cards 选中详情加入一跳关系说明
- 日期: 2026-06-18
- 执行人: Codex
- 部署环境: 3000 live frontend

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Diff 空白检查 | `git diff --check` | 通过 | 无 whitespace error |
| 前端生产构建 | `NEXT_TELEMETRY_DISABLED=1 npm run build` | 通过 | 仅出现仓库既有 lint warning |
| Docker 前端镜像 | `docker compose -f deployments/docker-compose.yml build frontend` | 通过 | npm engine/audit warning 为既有依赖状态 |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Cards + GeoJSON | `npm run test -- ua-cards-model geojson-api` | 通过 | 2 个测试文件，2 个测试用例通过 |

## 3. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| 关系面板 | 选中节点后显示一跳关系说明 | Puppeteer 进入 Cards，连续点击 layer/package/file 后出现 `ua-cards-relationship-panel`，首个文件节点关系行数为 1 | 通过 |
| 关系行点击 | 点击关系行可定位相关节点 | 点击第一条关系后，侧栏标题从 `callgraph_json.go` 切换为 `Exporter`，关系面板继续显示 11 条一跳关系 | 通过 |
| Map/Cards 切换 | 切换正常且 console error 为 0 | 从 Cards 点击 `地图`，URL 回到 `/graph`，画布存在，console error 为 0 | 通过 |

## 4. 部署步骤记录

1. 执行 `docker compose -f deployments/docker-compose.yml build frontend` 重建前端镜像。
2. 执行 `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend` 重启前端容器。
3. 执行 `docker compose -f deployments/docker-compose.yml ps frontend` 确认 `codescalpel-frontend` 为 Up，端口映射 `0.0.0.0:3000->3000`。
4. 执行 `curl -I --max-time 10 'http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards'` 返回 HTTP 200。

## 5. 验证证据

- Cards 关系面板浏览器截图: `/tmp/ua-cards-relationship-panel.png`。
- Cards 关系面板冒烟输出:
  - `rowCount: 1`
  - `selectedTitle: callgraph_json.go`
  - 点击关系行后 `selectedTitle: Exporter`
  - `CONSOLE_ERRORS: 0`
- Map 回归冒烟输出:
  - `href: http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph`
  - `hasCanvas: true`
  - `CONSOLE_ERRORS: 0`

## 6. 验证结论

本任务已通过构建、单测、3000 live 部署和真实浏览器症状级验证。关系说明面板能在 Cards 详情中展示一跳关系、实体路径和聚合状态，关系行点击可定位另一端节点，Map 视图未回归。
