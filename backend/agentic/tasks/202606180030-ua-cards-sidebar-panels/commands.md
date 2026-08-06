# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` / `git status --short --branch` | 确认任务时间与工作区状态 | 成功；task-id 时间戳 `202606180030`，`main` 与 `origin/main` 对齐 |
| 2 | `sed -n ... CardsInfoPanels.tsx` / `rg ... ua parity` | 阅读当前信息面板与 UA parity 文档 | 成功 |
| 3 | `rg --files reference/...Understand-Anything` / `sed -n ... reference NodeInfo/ProjectOverview/FileExplorer` | 对照 UA dashboard 侧栏相关源码 | 成功 |
| 4 | `rg ... cards.module.css` / `sed -n ... cards.module.css` / `rg ... locales.ts` | 确认本项目已有 sidebar tabs CSS 与 i18n 文案 | 成功 |
| 5 | `apply_patch` | 创建任务文档 | 成功 |
| 6 | `apply_patch` | 新增 panels 子模块和 `CardsSidebar` | 成功 |
| 7 | `apply_patch` | 将 `CardsInfoPanels.tsx` 改为 re-export，并让 `CardsGraphView` 接入 `CardsSidebar` | 成功 |
| 8 | `git diff --check` / `rg ... CardsSidebar...` | 检查空白错误和引用关系 | 成功；`git diff --check` 无输出 |
| 9 | `npm run test -- ua-cards-model geojson-api` | 回归 Cards 模型与 GeoJSON API 测试 | 成功；2 个测试文件、2 个测试通过 |
| 10 | `NEXT_TELEMETRY_DISABLED=1 npm run build` | 本地 Next 生产构建和类型检查 | 成功；仅出现仓库既有 lint warning |
| 11 | `docker compose -f deployments/docker-compose.yml build frontend` | 构建 live frontend 镜像 | 成功；构建过程中出现既有 Node 18 engine warning 与 npm audit 提示，未阻塞 |
| 12 | `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend` | 用新镜像重建并启动 3000 frontend 容器 | 成功 |
| 13 | `docker compose -f deployments/docker-compose.yml ps frontend` / `curl -I ...graph?view=cards` | 验证 frontend 容器与 HTTP 入口 | 成功；`codescalpel-frontend` 监听 `0.0.0.0:3000`，页面返回 HTTP 200 |
| 14 | `node - <<'NODE' ... CARDS_SIDEBAR_TABS_SMOKE` | 真实浏览器验证 Info/Files tabs、文件定位和代码查看 | 成功；Files tab 有 483 个文件按钮，点击文件后回到 Info 并打开代码查看，console error 为 0 |
| 15 | `node - <<'NODE' ... CARDS_SIDEBAR_MAP_SWITCH` | 真实浏览器验证 Cards 切回 Map | 成功；MapLibre canvas 出现，console error 为 0 |
| 16 | `view_image /tmp/ua-cards-sidebar-tabs.png` | 人眼确认真实页面截图 | 成功；右侧栏「信息 / 文件」tabs、文件详情和代码查看 dock 正常 |
| 17 | `git diff --check` / `git status --short --branch` / `git diff --stat` / `wc -l ...` | 最终提交前检查 | 成功；`git diff --check` 无输出，旧兼容文件降为 4 行 re-export |
