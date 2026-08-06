# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M && git status --short --branch` | 确认 task-id 时间前缀和工作区状态 | 成功，得到 `202606191011`；当前在 `main`，仅有 4 个历史无关脏文件 |
| 2 | `multi_agent_v1.spawn_agent` | 并行调研 UA pendingFocusContainer 行为 | 成功，子代理 `Beauvoir` 启动 |
| 3 | `rg` / `sed` 查看 UA pending focus 与 CardsGraphCanvas fit 逻辑 | 现状分析 | 成功 |
| 4 | `mkdir -p agentic/tasks/202606191011-ua-cards-container-focus-fit` | 创建任务目录 | 成功 |
| 5 | `npm test -- ua-cards-layer-containers.test.ts ua-cards-containers.test.ts ua-cards-detail-level.test.tsx` | 聚焦测试 | 成功，3 个测试文件 15 个测试通过 |
| 6 | `npm test -- ua-cards-layer-containers.test.ts ua-cards-containers.test.ts ua-cards-model.test.ts ua-cards-navigation-history.test.ts ua-cards-parity-smoke.test.tsx ua-cards-detail-level.test.tsx ua-cards-zoom-expand.test.ts && npm run build` | Cards 回归与前端构建 | 成功，7 个测试文件 30 个测试通过，构建通过 |
| 7 | `scripts/deploy-frontend-cached.sh` | 初次部署 pending focus 改动 | 成功，但随后根据子代理意见补了 AutoFit 触发修正，需要重新部署 |
| 8 | `npm test -- ua-cards-layer-containers.test.ts ua-cards-containers.test.ts ua-cards-model.test.ts ua-cards-navigation-history.test.ts ua-cards-parity-smoke.test.tsx ua-cards-detail-level.test.tsx ua-cards-zoom-expand.test.ts && npm run build` | AutoFit 修正后的 Cards 回归与前端构建 | 成功，7 个测试文件 30 个测试通过，构建通过 |
| 9 | `scripts/deploy-frontend-cached.sh` | 部署 AutoFit 修正后的最终版本 | 成功，镜像重建，`codescalpel-frontend` 重启 |
| 10 | `docker compose -f deployments/docker-compose.yml ps server frontend` | 检查 live 服务状态 | 成功，frontend Up，server healthy |
| 11 | `curl -I --max-time 10 http://localhost:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards` | 检查前端 HTTP | 成功，HTTP 200 |
| 12 | `frontend-verify` inline puppeteer 脚本 | 真实页面测量 container 展开后视口聚焦 | 成功，展开后 `centerDelta={x:0,y:0}`，console error 0 |
| 13 | `view_image` | 查看 container focus 截图 | 成功 |
