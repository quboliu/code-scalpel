# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch` | 确认上一切片提交推送后工作区状态 | 成功，`main...origin/main` 干净 |
| 2 | `sed -n ... NodeTooltip.tsx` | 阅读 UA 原生 NodeTooltip 源码 | 成功 |
| 3 | `rg -n "tooltip|title=|hover|NodeTooltip" ...` | 搜索 Cards 当前 tooltip/hover 状态 | 成功 |
| 4 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，`202606180338` |
| 5 | `mkdir -p agentic/tasks/202606180338-ua-cards-node-tooltip` | 创建任务目录 | 成功 |
| 6 | `apply_patch` | 创建需求、现状、设计、验证、交付和命令文档 | 成功 |
| 7 | `apply_patch` | 新增 `CardsNodeTooltip` 展示组件 | 成功 |
| 8 | `apply_patch` | 在 `CardsGraphCanvas` 接入 React Flow hover 回调和可见边统计 | 成功 |
| 9 | `apply_patch` | 补充 tooltip 中英文文案、CSS、测试和 parity matrix | 成功 |
| 10 | `git diff --check` | 检查补丁空白问题 | 成功 |
| 11 | `cd web/app && npm run test -- ua-cards-node-tooltip ua-cards-model geojson-api` | 跑 NodeTooltip、Cards model 和 geojson API 测试 | 成功，3 个测试文件、5 个用例通过 |
| 12 | `cd web/app && NEXT_TELEMETRY_DISABLED=1 npm run build` | 前端生产构建 | 成功；存在仓库既有 lint warning，无阻断错误 |
| 13 | `docker compose -f deployments/docker-compose.yml build frontend && docker compose -f deployments/docker-compose.yml up -d --no-deps frontend ...` | 构建并部署 3000 前端，随后 curl 冒烟 | 成功，Cards 页面返回 `HTTP/1.1 200 OK` |
| 14 | `node - <<'NODE' ... frontend-verify ...` | 第一次真实 hover 验证 | 功能通过，但截图显示靠底部节点时 tooltip 有截断风险 |
| 15 | `view_image /tmp/ua-cards-node-tooltip.png` | 查看第一次 hover 截图 | 成功，确认底部截断风险 |
| 16 | `apply_patch` | 将 tooltip 视口避让高度预估从 `190` 调整到 `270` | 成功 |
| 17 | `git diff --check && npm run test ... && NEXT_TELEMETRY_DISABLED=1 npm run build` | 修正后复测与构建 | 成功 |
| 18 | `docker compose -f deployments/docker-compose.yml build frontend && docker compose -f deployments/docker-compose.yml up -d --no-deps frontend ...` | 修正后重新部署 3000 | 成功 |
| 19 | `node - <<'NODE' ... frontend-verify ...` | 修正后真实 hover 复验 | 成功，tooltip 不超出视口，移出后消失，console error 为 0 |
| 20 | `view_image /tmp/ua-cards-node-tooltip-fixed.png` | 查看最终 hover 截图 | 成功，视觉状态符合预期 |
| 21 | `apply_patch` | 补齐验证记录与交付总结 | 成功 |
