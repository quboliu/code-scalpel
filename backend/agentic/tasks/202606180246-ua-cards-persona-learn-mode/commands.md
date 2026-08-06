# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch` | 确认上一任务提交推送后的工作区状态 | 成功，`main...origin/main` 干净 |
| 2 | `find .. -maxdepth 3 ...` | 查找 Understand Anything 本地源码位置 | 失败，遇到仓库外 `.data-uiprem/postgres` 权限拒绝；改用既有调研文档中的固定参考路径 |
| 3 | `rg -n "Understand|UA|Cards|cards" agentic/tasks docs/adr CONTEXT.md` | 查找既有 UA 调研和 Cards 约束 | 成功，定位到 `docs/research/reference-understand-anything-research.md` 和任务 `202606161314-understand-anything-view-research` |
| 4 | `find web/app/src/app/(dashboard)/codesets/[id]/graph/cards -maxdepth 3 -type f` | 盘点当前 Cards 文件结构 | 成功 |
| 5 | `sed -n ... docs/research/reference-understand-anything-research.md` / `sed -n ... 202606161314.../05-delivery.md` | 读取 UA 调研和 Cards 视图决策 | 成功 |
| 6 | `find reference/项目参考/Understand-Anything/.../dashboard/src -maxdepth 2 -type f` | 盘点 UA dashboard 源码 | 成功 |
| 7 | `sed -n ... App.tsx / PersonaSelector.tsx / LearnPanel.tsx / NodeInfo.tsx / store.ts` | 对照 UA persona、LearnPanel、侧栏优先级和 store 行为 | 成功 |
| 8 | `sed -n ... CardsHeader.tsx / CardsProjectOverviewPanel.tsx / useCardsTour.ts` / `rg -n ... graph/cards` | 阅读当前 Cards header、tour、overview 和模式相关实现 | 成功 |
| 9 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，`202606180246` |
| 10 | `apply_patch` | 创建本任务 5 份流程文档和 commands 记录 | 成功 |
| 11 | `apply_patch` | 新增 persona hook、Learn panel、Deep Dive panel，并接入 Header、Sidebar、GraphView、locale、CSS | 成功 |
| 12 | `git diff --check` | 检查 diff 空白和格式问题 | 成功 |
| 13 | `npm run test -- ua-cards-model geojson-api` | 跑 Cards 模型和 geojson API 相关前端测试 | 成功，2 个测试文件通过 |
| 14 | `NEXT_TELEMETRY_DISABLED=1 npm run build` | 本地 Next production build | 成功，仅有仓库既有 lint warning |
| 15 | `docker compose -f deployments/docker-compose.yml build frontend` | 重建生产前端镜像 | 成功，生成 `code-scalpel:latest` |
| 16 | `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend` / `curl -I ...view=cards` | 部署到 3000 并检查 HTTP | 成功，frontend Up，HTTP 200 |
| 17 | `frontend-verify` Puppeteer 脚本 | 首次验证 Persona/Learn 模式 | 失败，开始导览后 Learn active step 被 InfoPanel 替换；根因是 selection 独占侧栏 |
| 18 | `apply_patch` | 修正 Sidebar 为 Info + LearnPanel 叠放，并补充布局样式 | 成功 |
| 19 | `git diff --check` / `npm run test -- ua-cards-model geojson-api` / `NEXT_TELEMETRY_DISABLED=1 npm run build` | 修正后重新验证静态检查、测试和本地 build | 成功 |
| 20 | `docker compose -f deployments/docker-compose.yml build frontend && docker compose ... up -d --no-deps frontend && curl -I ...` | 修正后重新部署到 3000 | 成功，frontend Up，HTTP 200 |
| 21 | `frontend-verify` Puppeteer 脚本 | 验证 Learn panel、tour start/next/end、Deep Dive、Overview、Map 回归 | 成功，console error 为 0，截图 `/tmp/ua-cards-persona-learn-mode.png` |
