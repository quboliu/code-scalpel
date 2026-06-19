# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 确认 task-id 时间前缀 | 成功，得到 `202606190936` |
| 2 | `git status --short --branch` | 确认当前分支与工作区状态 | 成功，当前在 `main`，存在 4 个历史无关脏文件 |
| 3 | `sed` 查看 CardsGraphView/CardsGraphCanvas/CardsNodes/cardsContainers 等文件 | 现状分析 | 成功 |
| 4 | `multi_agent_v1.spawn_agent` | 并行调研 UA container 与 Cards 接入风险 | 成功，子代理 `Darwin` 启动 |
| 5 | `mkdir -p agentic/tasks/202606190936-ua-cards-layer-container-ui` | 创建任务目录 | 成功 |
| 6 | `npm test -- ua-cards-layer-containers.test.ts ua-cards-containers.test.ts ua-cards-detail-level.test.tsx` | 聚焦测试 | 成功，3 个测试文件 15 个测试通过 |
| 7 | `npm test -- ua-cards-layer-containers.test.ts ua-cards-containers.test.ts ua-cards-model.test.ts ua-cards-navigation-history.test.ts ua-cards-parity-smoke.test.tsx ua-cards-detail-level.test.tsx ua-cards-zoom-expand.test.ts && npm run build` | Cards 回归与前端构建 | 第一次失败，`cardsModel.ts` fallback layout 漏配 `container` kind |
| 8 | `rg` / `sed` 检查 `Record<CardsNodeKind>` 漏项 | 定位类型漏项 | 成功 |
| 9 | `npm test -- ua-cards-layer-containers.test.ts ua-cards-containers.test.ts ua-cards-model.test.ts ua-cards-navigation-history.test.ts ua-cards-parity-smoke.test.tsx ua-cards-detail-level.test.tsx ua-cards-zoom-expand.test.ts && npm run build` | Cards 回归与前端构建 | 成功，7 个测试文件 30 个测试通过，构建通过 |
| 10 | `scripts/deploy-frontend-cached.sh` | 部署前端到 3000 | 成功，镜像重建，`codescalpel-frontend` 重启 |
| 11 | `docker compose -f deployments/docker-compose.yml ps server frontend` | 检查 live 服务状态 | 成功，frontend Up，server healthy |
| 12 | `curl -I --max-time 10 http://localhost:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards` | 检查前端 HTTP | 成功，HTTP 200 |
| 13 | `frontend-verify` inline puppeteer 脚本 | 真实页面冒烟 | 第一次失败，脚本使用 Node 环境不存在的 `CSS.escape` |
| 14 | `frontend-verify` inline puppeteer 脚本 | 真实页面冒烟 | 成功，layer `containerCount=2`，展开后 `expandedCount=1`，console error 0 |
| 15 | `view_image` | 查看 collapsed/expanded 截图 | 成功，确认非空白且 container/package 可见 |
| 16 | `multi_agent_v1.close_agent` | 关闭调研子代理 | 成功 |
