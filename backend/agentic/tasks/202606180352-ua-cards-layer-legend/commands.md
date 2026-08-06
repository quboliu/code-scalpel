# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch` | 确认上一切片提交推送后工作区状态 | 成功，`main...origin/main` 干净 |
| 2 | `sed -n ... LayerLegend.tsx` | 阅读 UA 原生 LayerLegend 源码 | 成功 |
| 3 | `rg -n "LayerLegend|legend|nodeKinds|..." ...` | 搜索 Cards 当前 legend/filter 状态 | 成功 |
| 4 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，`202606180352` |
| 5 | `mkdir -p agentic/tasks/202606180352-ua-cards-layer-legend` | 创建任务目录 | 成功 |
| 6 | `apply_patch` | 创建需求、现状、设计、验证、交付和命令文档 | 成功 |
| 7 | `apply_patch` | 新增 `CardsLayerLegend`，接入 `CardsGraphCanvas` / `CardsGraphView` / locale / CSS / 测试，并更新 UA parity matrix | 成功 |
| 8 | `git diff --check && cd web/app && npm run test -- ua-cards-layer-legend ua-cards-model geojson-api && NEXT_TELEMETRY_DISABLED=1 npm run build` | 首轮静态检查、目标单测、前端构建 | 失败，单测发现 active layer 新排序后测试期望未更新 |
| 9 | `apply_patch` | 修正 `ua-cards-layer-legend` 单测，使 active layer 排第一符合设计 | 成功 |
| 10 | `git diff --check && cd web/app && npm run test -- ua-cards-layer-legend ua-cards-model geojson-api && NEXT_TELEMETRY_DISABLED=1 npm run build` | 复跑静态检查、目标单测、前端构建 | 成功；仅有仓库既有 lint warning |
| 11 | `docker compose -f deployments/docker-compose.yml build frontend && docker compose -f deployments/docker-compose.yml up -d --no-deps frontend && sleep 5 && docker compose -f deployments/docker-compose.yml ps frontend && curl -I ...view=cards` | 首轮部署 frontend 到 3000 并检查 HTTP | 成功，frontend 为 Up，返回 `HTTP/1.1 200 OK` |
| 12 | `frontend-verify` Puppeteer harness | 首轮真实浏览器验证 Cards legend、active 状态、map 视图和 console error | 成功，console error 为 0；截图显示图例略压第一排节点 |
| 13 | `view_image /tmp/ua-cards-layer-legend.png` | 查看首轮总览截图 | 成功，确认图例与第一排节点视觉竞争 |
| 14 | `apply_patch` | 把图例移动到 breadcrumb 同一水平带，改为最多 4 项加剩余计数，并补文案/测试 | 成功 |
| 15 | `git diff --check && cd web/app && npm run test -- ua-cards-layer-legend ua-cards-model geojson-api && NEXT_TELEMETRY_DISABLED=1 npm run build` | 第二轮静态检查、目标单测、前端构建 | 成功；仅有仓库既有 lint warning |
| 16 | `docker compose -f deployments/docker-compose.yml build frontend && docker compose -f deployments/docker-compose.yml up -d --no-deps frontend && sleep 5 && docker compose -f deployments/docker-compose.yml ps frontend && curl -I ...view=cards` | 第二轮部署 frontend 到 3000 | 成功，frontend 为 Up，返回 `HTTP/1.1 200 OK` |
| 17 | `frontend-verify` Puppeteer harness | 第二轮真实浏览器验证节点重叠数 | 成功，节点重叠数为 0，console error 为 0；截图显示 `+N 层` 被挤出可见区域 |
| 18 | `view_image /tmp/ua-cards-layer-legend-compact.png` | 查看第二轮总览截图 | 成功，确认末尾计数不可见 |
| 19 | `apply_patch` | 把可见 layer item 降到 3 个，保证 `+N 层` 可见，并更新测试 | 成功 |
| 20 | `git diff --check && cd web/app && npm run test -- ua-cards-layer-legend ua-cards-model geojson-api && NEXT_TELEMETRY_DISABLED=1 npm run build` | 最终静态检查、目标单测、前端构建 | 成功；3 个测试文件、6 个测试通过；仅有仓库既有 lint warning |
| 21 | `docker compose -f deployments/docker-compose.yml build frontend && docker compose -f deployments/docker-compose.yml up -d --no-deps frontend && sleep 5 && docker compose -f deployments/docker-compose.yml ps frontend && curl -I ...view=cards` | 最终部署 frontend 到 3000 | 成功，frontend 为 Up，返回 `HTTP/1.1 200 OK` |
| 22 | `frontend-verify` Puppeteer harness | 最终真实浏览器验证 legend、active 状态、节点重叠、map 视图和 console error | 成功：`+5 层` 可见，节点重叠数 0，console error 0 |
| 23 | `view_image /tmp/ua-cards-layer-legend-final.png` | 查看最终总览截图 | 成功，视觉状态正常 |
| 24 | `apply_patch` | 更新需求、设计、验证、交付和命令文档 | 成功 |
| 25 | `git diff --check` | 最终提交前检查空白和补丁格式 | 成功 |
| 26 | `git status --short --branch` | 最终提交前确认分支和改动范围 | 成功，位于 `main...origin/main`，仅有本切片相关改动 |
| 27 | `git diff --stat` | 查看最终提交范围摘要 | 成功，改动集中在 Cards layer legend、locale、测试、UA parity matrix 和任务文档 |
