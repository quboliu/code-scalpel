# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` / `git status --short --branch` / `git log --oneline --decorate -3` | 确认任务时间、分支与工作区状态 | 成功；`main` 干净并与 `origin/main` 对齐 |
| 2 | `sed -n ... CardsGraphView.tsx` / `cards.module.css` / `06-ua-parity-matrix.md` | 阅读现状和上一切片矩阵 | 成功 |
| 3 | `sed -n ... cardsModel.ts` / `rg ... cardsModel.ts` | 确认 Cards 类型导出 | 成功 |
| 4 | `apply_patch` | 创建任务文档 | 成功 |
| 5 | `apply_patch` | 新增 `CardsHeader`、`CardsBreadcrumb`、`CardsGraphCanvas`、`CardsOnboardingOverlay`，并改造 `CardsGraphView` 接入这些 shell 组件 | 成功 |
| 6 | `npm run test -- ua-cards-model geojson-api` | 回归 Cards 模型与 GeoJSON API 相关测试 | 成功；2 个测试文件、2 个测试通过 |
| 7 | `NEXT_TELEMETRY_DISABLED=1 npm run build` | 本地前端生产构建与类型检查 | 成功；仅出现仓库既有 lint warning |
| 8 | `git status --short --branch` / `git diff --stat` / `sed -n ...` | 复核工作区范围、读取 frontend-verify skill、检查验证文档现状 | 成功 |
| 9 | `git diff --check` / `wc -l ...` / `rg ...` | 检查 diff 空白错误、统计拆分后文件行数、确认关键组件与测试标识 | 成功；`CardsGraphView.tsx` 为 514 行 |
| 10 | `docker compose -f deployments/docker-compose.yml build frontend` | 构建 live frontend 镜像 | 成功；构建过程中出现既有 Node 18 engine warning 与 npm audit 提示，未阻塞 |
| 11 | `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend` | 用新镜像重建并启动 3000 frontend 容器 | 成功 |
| 12 | `docker compose -f deployments/docker-compose.yml ps frontend` / `curl -I ...graph?view=cards` | 验证 frontend 容器与 HTTP 入口 | 成功；`codescalpel-frontend` 监听 `0.0.0.0:3000`，页面返回 HTTP 200 |
| 13 | `docker inspect -f '{{.State.Status}} {{.State.Health.Status}} ...' codescalpel-frontend` | 尝试读取容器健康状态 | 失败；frontend 容器未配置 Docker healthcheck，模板读取 `.State.Health` 报错，不影响服务状态 |
| 14 | `node - <<'NODE' ... frontend-verify ...` | 第一次 Cards 浏览器冒烟：打开筛选面板与路径弹窗 | 失败；新会话 onboarding 覆盖层拦截 header 点击，筛选面板未打开 |
| 15 | `node - <<'NODE' ... frontend-verify ...` | 第二次 Cards 浏览器冒烟：关闭 onboarding 后继续验证 | 失败；验证脚本把 Node 侧变量直接放进 `page.evaluate`，浏览器上下文找不到该变量 |
| 16 | `node - <<'NODE' ... frontend-verify ...` | 修正验证脚本后重跑 Cards 冒烟 | 成功；8 个节点、6 条边，搜索、筛选面板、路径弹窗可用，console error 为 0；截图 `/tmp/ua-cards-shell-state.png` |
| 17 | `node - <<'NODE' ... frontend-verify ...` | 验证 Cards 切回 Map 视图 | 成功；URL 回到 `/graph`，MapLibre canvas 出现，console error 为 0 |
| 18 | `view_image /tmp/ua-cards-shell-state.png` | 人眼确认真实页面截图 | 成功；路径弹窗覆盖在 Cards 画布上，背景节点和信息栏仍可见 |
| 19 | `apply_patch` / `git diff --check` / `sed -n ... 05-delivery.md` | 补齐验证与交付文档，并执行最终空白检查 | 成功；`git diff --check` 无输出 |
