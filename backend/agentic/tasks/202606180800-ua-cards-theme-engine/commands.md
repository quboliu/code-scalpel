# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch` | 确认上一任务结束后工作区状态 | 成功，主分支干净 |
| 2 | `sed ... UA ThemePicker/ThemeContext/presets` | 阅读 UA 原生主题实现 | 成功 |
| 3 | `sed ... CardsThemeMenu/useCardsTheme` / `rg theme` | 阅读 Cards 当前主题实现 | 成功 |
| 4 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，`202606180800` |
| 5 | `apply_patch` | 创建任务需求、现状、设计、验证、交付和命令文档 | 成功 |
| 6 | `apply_patch` | 扩展 `useCardsTheme`，新增 preset/accent/font 配置模型 | 成功 |
| 7 | `apply_patch` | 改造 chrome、shell、header、theme menu、CSS 和 locale | 成功 |
| 8 | `NEXT_TELEMETRY_DISABLED=1 npm run build` | 前端生产构建验证 | 成功，存在既有 lint warning |
| 9 | `git diff --check && git diff --stat` | 检查补丁格式和改动范围 | 成功 |
| 10 | `docker compose -f deployments/docker-compose.yml build frontend && docker compose -f deployments/docker-compose.yml up -d --no-deps frontend` | 构建并部署 3000 frontend | 成功 |
| 11 | `curl .../graph?view=cards` | 验证 3000 页面可达 | 成功，HTTP `200` |
| 12 | `frontend-verify` / Puppeteer 脚本 | 真实浏览器验证 theme menu、preset/accent/font 切换、CSS variables、localStorage 和 console error | 成功，Console errors `0` |
| 13 | `view_image /tmp/ua-cards-theme-engine.png` | 查看验证截图 | 成功 |
| 14 | `apply_patch` | 补齐验证记录、交付总结和命令记录 | 成功 |
