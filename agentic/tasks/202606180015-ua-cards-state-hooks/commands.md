# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch` / `git log --oneline --decorate -5` / `date +%Y%m%d%H%M` | 确认分支、工作区、任务时间 | 成功；`main` 干净并与 `origin/main` 对齐，时间戳 `202606180015` |
| 2 | `sed -n ... CardsGraphView.tsx` / `sed -n ... task template` | 阅读主视图现状和任务模板 | 成功 |
| 3 | `sed -n ... CardsGraphView.tsx` / `cardsViewTypes.ts` / `cardsVisibleGraph.ts` / `rg --files ...cards` | 梳理 Cards 交互状态、可见图 helper 和文件结构 | 成功 |
| 4 | `apply_patch` | 创建任务文档 | 成功 |
| 5 | `sed -n ... cardsModel.ts` / `CardsInfoPanels.tsx` / `CardsCodeViewer.tsx` | 确认 Cards 类型和代码查看入口 | 成功 |
| 6 | `apply_patch` | 新增 `useCardsNavigation`、`useCardsFilters`、`useCardsSearch`、`useCardsPathFinder`、`useCardsCodeViewer`、`useCardsOnboarding`、`useCardsTour`、`useCardsKeyboardShortcuts` | 成功 |
| 7 | `apply_patch` | 改造 `CardsGraphView` 接入 hooks，移除旧内联状态和回调 | 成功 |
| 8 | `rg ... CardsGraphView.tsx` / `wc -l ...` | 搜索旧 setter 和统计行数 | 成功；主视图降至 396 行；旧 setter 在主视图中无匹配 |
| 9 | `git diff --check` | 检查 diff 空白错误 | 成功；无输出 |
| 10 | `npm run test -- ua-cards-model geojson-api` | 回归 Cards 模型与 GeoJSON API 测试 | 成功；2 个测试文件、2 个测试通过 |
| 11 | `NEXT_TELEMETRY_DISABLED=1 npm run build` | 本地 Next 生产构建和类型检查 | 成功；仅出现仓库既有 lint warning |
| 12 | `git status --short --branch` / `git diff --stat` / `wc -l ...` / `rg ...useCards...` | 复核 diff 范围和 hooks 接入 | 成功 |
| 13 | `sed -n .agents/skills/frontend-verify/SKILL.md` | 读取真实前端验证 skill | 成功 |
| 14 | `docker compose -f deployments/docker-compose.yml build frontend` | 构建 live frontend 镜像 | 成功；构建过程中出现既有 Node 18 engine warning 与 npm audit 提示，未阻塞 |
| 15 | `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend` | 用新镜像重建并启动 3000 frontend 容器 | 成功 |
| 16 | `docker compose -f deployments/docker-compose.yml ps frontend` / `curl -I ...graph?view=cards` | 验证 frontend 容器与 HTTP 入口 | 成功；`codescalpel-frontend` 监听 `0.0.0.0:3000`，页面返回 HTTP 200 |
| 17 | `node - <<'NODE' ... frontend-verify ... CARDS_STATE_HOOKS_SMOKE` | 真实浏览器验证 Cards 状态交互 | 成功；筛选、路径、`?` 帮助、节点 drill、代码查看可用，console error 为 0 |
| 18 | `node - <<'NODE' ... frontend-verify ... CARDS_STATE_HOOKS_MAP_SWITCH` | 真实浏览器验证 Cards 切回 Map | 成功；MapLibre canvas 出现，console error 为 0 |
| 19 | `view_image /tmp/ua-cards-state-hooks.png` | 人眼确认真实页面截图 | 成功；代码查看 dock、文件信息侧栏和顶部工具栏正常 |
| 20 | `git diff --check` / `git status --short --branch` / `git diff --stat` / `sed -n ... 05-delivery.md` | 最终提交前检查 | 成功；`git diff --check` 无输出，diff 范围符合本任务 |
