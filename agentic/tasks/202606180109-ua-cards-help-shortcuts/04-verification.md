# 04 部署与验证

## 文档信息

- Task ID: 202606180109-ua-cards-help-shortcuts
- 需求标题: Cards 帮助与快捷键面板
- 日期: 2026-06-18
- 执行人: Codex
- 部署环境: 3000 live frontend

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Diff 空白检查 | `git diff --check` | 通过 | 无 whitespace error |
| 前端生产构建 | `NEXT_TELEMETRY_DISABLED=1 npm run build` | 通过 | 仅有仓库既有 lint warning |
| Docker 前端镜像 | `docker compose -f deployments/docker-compose.yml build frontend` | 通过 | BuildKit 输出一条缓存阶段 `not found` 噪声，但最终镜像 built 成功 |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Cards + GeoJSON | `npm run test -- ua-cards-model geojson-api` | 通过 | 2 个测试文件，2 个测试用例通过 |

## 3. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| 问号按钮 | 打开 Help overlay | 点击右上角问号后显示 `Cards 帮助` | 通过 |
| `?` 快捷键 | 打开 Help overlay | 点击画布后按 `Shift+/` 打开 Help overlay | 通过 |
| 输入框忽略 `?` | 搜索输入中输入 `?` 不打开 Help | 搜索框输入 `?` 后 Help 未打开 | 通过 |
| Escape | 关闭 Help overlay | Help 打开后按 Escape，overlay 消失 | 通过 |
| 启动导览 | Help 可打开 onboarding | 点击 `开始导览` 后 Help 关闭，onboarding 标题为 `从项目层开始阅读` | 通过 |
| Map 回归 | Cards 切回 Map 正常 | URL 回到 `/graph`，画布存在，console error 为 0 | 通过 |

## 4. 部署步骤记录

1. 执行 `docker compose -f deployments/docker-compose.yml build frontend` 重建前端镜像。
2. 执行 `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend` 重启前端容器。
3. 执行 `docker compose -f deployments/docker-compose.yml ps frontend` 确认容器 Up。
4. 执行 `curl -I --max-time 10 ...view=cards` 返回 HTTP 200。

## 5. 验证证据

- Help overlay 截图：`/tmp/ua-cards-help-overlay.png`。
- Puppeteer Help 验证输出：
  - `title: Cards 帮助`
  - `closedByEscape: true`
  - `ignoredInInput: true`
  - `openedByShortcut: true`
  - `tourStarted.helpClosed: true`
  - `tourStarted.onboardingTitle: 从项目层开始阅读`
  - `CONSOLE_ERRORS: 0`
- Map 回归输出：
  - `href: http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph`
  - `hasCanvas: true`
  - `CONSOLE_ERRORS: 0`

## 6. 验证结论

本任务已通过构建、测试、3000 live 部署和真实浏览器症状级验证。Cards 帮助入口已从 onboarding 中拆出，问号按钮和 `?` 键打开 Help overlay，onboarding 保留为导览并可从 Help 主动启动。
