# 04 部署与验证

## 文档信息

- Task ID: 202606180056-ua-cards-export-menu
- 需求标题: Cards 视图导出菜单
- 日期: 2026-06-18
- 执行人: Codex
- 部署环境: 3000 live frontend

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Diff 空白检查 | `git diff --check` | 通过 | 无 whitespace error |
| 前端生产构建 | `NEXT_TELEMETRY_DISABLED=1 npm run build` | 通过 | 仅有仓库既有 lint warning |
| Docker 前端镜像 | `docker compose -f deployments/docker-compose.yml build frontend` | 通过 | npm engine/audit warning 为既有依赖状态 |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Cards + GeoJSON | `npm run test -- ua-cards-model geojson-api` | 通过 | 2 个测试文件，2 个测试用例通过 |

## 3. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| 导出菜单 | 点击导出后出现三项菜单 | Puppeteer 识别菜单文本包含 `概览 JSON`、`节点 CSV`、`边 CSV`，菜单几何为 `282x212` | 通过 |
| CSV 下载 | 点击 Nodes CSV 触发下载 | 下载 `code-scalpel-cards-nodes.csv`，大小 1,719,022 bytes，6869 行，表头正确 | 通过 |
| Map 回归 | Cards 切回 Map 正常 | URL 回到 `/graph`，画布存在，console error 为 0 | 通过 |

## 4. 部署步骤记录

1. 执行 `docker compose -f deployments/docker-compose.yml build frontend` 重建前端镜像。
2. 执行 `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend` 重启前端容器。
3. 第一次紧跟容器重启执行 `curl` 命中 Next 尚未完全 ready，返回 `Recv failure: Connection reset by peer`。
4. 等待 5 秒后重试 `docker compose -f deployments/docker-compose.yml ps frontend` 和 `curl -I ...view=cards`，容器 Up，HTTP 200。

## 5. 验证证据

- 导出菜单打开态截图：`/tmp/ua-cards-export-menu-open.png`。
- 导出后页面截图：`/tmp/ua-cards-export-menu.png`。
- Puppeteer 导出验证输出：
  - `menuText: 概览 JSON项目、层级和包摘要节点 CSV导出 layer、package、file、symbol边 CSV导出符号关系和聚合状态`
  - `closedByEscape: true`
  - `downloadedBytes: 1719022`
  - `firstLine: kind,id,nodeId,label,packageId,fileId,symbolKind,loc,degree`
  - `lineCount: 6869`
  - `CONSOLE_ERRORS: 0`
- Map 回归输出：
  - `href: http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph`
  - `hasCanvas: true`
  - `CONSOLE_ERRORS: 0`

## 6. 验证结论

本任务已通过构建、测试、3000 live 部署和真实浏览器症状级验证。Cards Header 已从单一 JSON 导出按钮升级为三格式导出菜单，CSV 下载和 Map 回归均正常。
