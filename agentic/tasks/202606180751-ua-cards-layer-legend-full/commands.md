# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch && curl ...graph?view=cards` | 确认上一任务完成后状态 | 成功，主分支干净，HTTP `200` |
| 2 | `sed ... UA LayerLegend.tsx / CardsLayerLegend.tsx / cards.module.css` | 对照 UA 与 Cards layer legend 实现 | 成功 |
| 3 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，`202606180751` |
| 4 | `apply_patch` | 创建任务需求、现状、设计、验证、交付和命令文档 | 成功 |
| 5 | `apply_patch` | 修改 `CardsLayerLegend.tsx`，移除折叠逻辑并渲染全部 layer | 成功 |
| 6 | `git diff --check && git diff --stat` | 检查补丁格式和改动范围 | 成功 |
| 7 | `NEXT_TELEMETRY_DISABLED=1 npm run build` | 前端生产构建验证 | 成功，存在既有 lint warning |
| 8 | `docker compose -f deployments/docker-compose.yml build frontend && docker compose -f deployments/docker-compose.yml up -d --no-deps frontend` | 构建并部署 3000 frontend | 成功 |
| 9 | `curl .../graph?view=cards` | 验证 3000 页面可达 | 成功，HTTP `200` |
| 10 | `frontend-verify` / Puppeteer 脚本 | 真实浏览器验证全量 layer legend、drill-in active/dimmed 与 console error | 成功，overview `8` 项，detail `8` 项，active `1`，dimmed `7`，Console errors `0` |
| 11 | `view_image /tmp/ua-cards-layer-legend-full.png` | 查看验证截图 | 成功 |
| 12 | `apply_patch` | 补齐验证记录、交付总结和命令记录 | 成功 |
