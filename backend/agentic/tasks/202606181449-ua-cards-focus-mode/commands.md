# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` / `git status --short --branch` | 生成任务号并确认工作区 | 成功，任务号 `202606181449`，工作区干净 |
| 2 | `rg -n "focusNode|..." ...` | 对照本地 Cards 与 UA 原生 focus 实现 | 成功，确认 UA 有 Focus mode，本地 Cards 暂无同等能力 |
| 3 | `sed -n ...UA NodeInfo.tsx GraphView.tsx` / `sed -n ...CardsSelectionInfoPanel.tsx cardsVisibleGraph.ts CardsGraphCanvas.tsx locales.ts cards.module.css` | 阅读 UA 入口/过滤/浮层逻辑与本地可复用实现 | 成功 |
| 4 | `apply_patch` | 创建需求、现状、设计、验证、交付和命令记录 | 成功 |
| 5 | `apply_patch` | 新增 `focusVisibleGraph`，接入 CardsGraphView focus 状态、InfoPanel 按钮、画布浮层、locale 和 CSS | 成功 |
| 6 | `apply_patch` | 新增 Focus mode 单测 | 成功 |
| 7 | `npm run test -- src/__tests__/codesets/ua-cards-focus-mode.test.ts src/__tests__/codesets/ua-cards-selection-info-panel.test.tsx` | 运行 focus 和信息面板相关测试 | 成功，2 个测试文件、7 个测试通过 |
| 8 | `npx tsc --noEmit` | TypeScript 类型检查 | 首次失败，旧测试未传新增 props；修复后成功 |
| 9 | `apply_patch` | 将 `InfoPanel` 的 focus props 设为可选并提供默认值 | 成功 |
| 10 | `npm run test -- src/__tests__/codesets/ua-cards-focus-mode.test.ts src/__tests__/codesets/ua-cards-selection-info-panel.test.tsx` / `npx tsc --noEmit` | 复跑测试与类型检查 | 成功 |
| 11 | `npm run build` | 前端生产构建 | 成功，存在仓库既有 lint warning |
| 12 | `docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend` | 重新构建并部署 3000 前端 | 成功；观察到 `npm ci` 实际执行约 14 秒 |
| 13 | `docker compose -f deployments/docker-compose.yml ps frontend` / `curl -I --max-time 10 ...graph?view=cards` | 确认容器状态与 HTTP 可访问性 | 成功，前端 `Up`，页面返回 `200 OK` |
| 14 | `frontend-verify` 浏览器脚本（`ContextAssembler`） | 初次验证 Focus mode 节点数收缩 | 失败；React Flow `onlyRenderVisibleElements` 导致 DOM 计数只代表 viewport 附近节点，验证口径错误 |
| 15 | `frontend-verify` 浏览器脚本（`pkg/rag`） | 使用 package 级搜索重新验证 Focus mode | 成功，聚焦前 12 节点/6 边，聚焦后 1 节点/0 边，退出后恢复，`CONSOLE_ERRORS: 0` |
| 16 | `view_image /tmp/ua-cards-focus-mode.png` | 人眼核对浏览器截图 | 成功 |
| 17 | `apply_patch` | 更新验证、交付和命令记录 | 成功 |
| 18 | `git diff --check` / `git diff --stat` / `git status --short --branch` | 提交前检查空白、差异规模和工作区状态 | 成功，空白检查无输出，差异集中在 Cards Focus mode 相关文件和任务文档 |
| 19 | `git add ...` / `git commit -m "feat(graph): 接入 Cards Focus 模式" -m "task: 202606181449-ua-cards-focus-mode"` | 创建当前任务提交 | 成功，提交 `2939c137` |
