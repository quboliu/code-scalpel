# 04 部署与验证

## 文档信息

- Task ID: 202606180118-ua-cards-theme-menu
- 需求标题: Cards 主题菜单与持久化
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
| 主题菜单 | 点击主题按钮出现菜单 | 菜单文本包含 `深色`、`浅色`、`对比增强` | 通过 |
| 浅色主题 | 选择后 `data-theme=light` | 选择浅色后 root `data-theme=light`，`--ua-root=#f4f6f4`，`--ua-accent=#2f7d7a` | 通过 |
| 持久化 | reload 后仍为浅色 | reload 后 root 仍为 `data-theme=light` | 通过 |
| 对比主题 | 选择后 `data-theme=contrast` | 选择后 root `data-theme=contrast`，`--ua-root=#040806`，`--ua-accent=#75f0b2` | 通过 |
| Map 回归 | Cards 切回 Map 正常 | URL 回到 `/graph`，画布存在，console error 为 0 | 通过 |

## 4. 部署步骤记录

1. 执行 `docker compose -f deployments/docker-compose.yml build frontend` 重建前端镜像。
2. 执行 `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend` 重启前端容器。
3. 执行 `docker compose -f deployments/docker-compose.yml ps frontend` 确认容器 Up。
4. 执行 `curl -I --max-time 10 ...view=cards` 返回 HTTP 200。

## 5. 验证证据

- 高对比主题截图：`/tmp/ua-cards-theme-contrast.png`。
- Puppeteer 主题验证输出：
  - `initial: dark`
  - `menuText: 深色默认沉浸式地图阅读界面浅色适合明亮环境和长时间阅读对比增强更高文字与边界对比度`
  - `light.theme: light`
  - `afterReload: light`
  - `contrast.theme: contrast`
  - `CONSOLE_ERRORS: 0`
- Map 回归输出：
  - `href: http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph`
  - `hasCanvas: true`
  - `CONSOLE_ERRORS: 0`

## 6. 验证结论

本任务已通过构建、测试、3000 live 部署和真实浏览器症状级验证。Cards 主题入口已从无效 class toggle 升级为真实主题菜单，支持状态显示、主题变量和刷新持久化。
