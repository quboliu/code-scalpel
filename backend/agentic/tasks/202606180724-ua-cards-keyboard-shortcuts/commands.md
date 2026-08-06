# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch && docker compose ... ps && curl ...graph?view=cards` | 确认上一任务完成后主分支、服务和 3000 状态 | 成功，主分支干净，frontend/server Up，HTTP `200` |
| 2 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，`202606180724` |
| 3 | `rg -n keydown/Escape/keyboard ...` | 搜索 Cards 与 UA 快捷键实现 | 成功 |
| 4 | `sed ... useCardsKeyboardShortcuts.ts / cardsShortcutRegistry.ts / UA App.tsx / UA useKeyboardShortcuts.ts` | 阅读当前实现和 UA 参考实现 | 成功 |
| 5 | `apply_patch` | 创建任务需求、现状、设计、验证、交付和命令文档 | 成功 |
| 6 | `rg -n cardsShortcut...` | 查找现有快捷键测试和调用点 | 成功 |
| 7 | `apply_patch` | 扩展 shortcut registry、locale、command registry、keyboard hook、GraphView 和单测 | 成功 |
| 8 | `git diff --check && git diff --stat` | 检查空白和变更范围 | 成功 |
| 9 | `npm run test -- ua-cards-shortcut-registry` | 跑快捷键 registry 单测 | 成功，`5` tests passed |
| 10 | `NEXT_TELEMETRY_DISABLED=1 npm run build` | 前端生产构建 | 成功，仅有既有 lint warning |
| 11 | `docker compose -f deployments/docker-compose.yml build frontend && ... up -d --no-deps frontend` | 构建并部署 3000 frontend | 成功，HTTP `200` |
| 12 | `node - <<'NODE' ... frontend-verify keyboard smoke ...` | 首次真实键盘冒烟 | 失败，`Shift+?` 未打开 help；同时发现当前项目无 diff 数据时不能用 legend 判断 `d` |
| 13 | `sed/rg CardsDiffToggle.tsx useCardsDiffOverlay.ts` | 诊断 diff 快捷键验证口径 | 成功，确认无 diff 数据时 legend 不显示 |
| 14 | `node - <<'NODE' ... key event probe ...` | 诊断 Puppeteer 中 `Shift+/` 与 `?` 的键值 | 成功，确认 `Shift+/` 产生 `key="/" shiftKey=true`，`?` 产生 `key="?" shiftKey=false` |
| 15 | `apply_patch` | 让 `?` 快捷键同时兼容已解析 `?` 与物理 `Shift+/`；补 export Escape 优先级 | 成功 |
| 16 | `npm run test -- ua-cards-shortcut-registry` | 复跑快捷键单测 | 成功，`5` tests passed |
| 17 | `NEXT_TELEMETRY_DISABLED=1 npm run build` | 复跑前端生产构建 | 成功，仅有既有 lint warning |
| 18 | `docker compose -f deployments/docker-compose.yml build frontend && ... up -d --no-deps frontend` | 部署最终修正版到 3000 | 成功，HTTP `200` |
| 19 | `node - <<'NODE' ... frontend-verify keyboard smoke ...` | 真实键盘冒烟验证最终版本 | 成功，`Shift+?`、`f`、`p`、`e`、Escape 关闭、drill-back 均通过，Console errors `0` |
| 20 | `view_image /tmp/ua-cards-keyboard-shortcuts.png` | 查看键盘冒烟截图 | 成功 |
| 21 | `apply_patch` | 更新验证记录、交付总结和命令记录 | 成功 |
