# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M && git status --short --branch` | 确认 task-id 时间前缀和工作区状态 | 成功，得到 `202606191000`；当前在 `main`，仅有 4 个历史无关脏文件 |
| 2 | `multi_agent_v1.spawn_agent` | 并行调研 UA expanded container 内部布局 | 成功，子代理 `Aquinas` 启动 |
| 3 | `mkdir -p agentic/tasks/202606191000-ua-cards-container-inner-layout` | 创建任务目录 | 成功 |
| 4 | `sed` 读取 UA `GraphView.tsx` / `ContainerNode.tsx` / `store.ts` | 调研 expanded container parent/extent/cache 逻辑 | 成功 |
| 5 | `npm test -- ua-cards-layer-containers.test.ts ua-cards-containers.test.ts ua-cards-detail-level.test.tsx` | 聚焦测试 | 成功，3 个测试文件 15 个测试通过 |
| 6 | `npm test -- ua-cards-layer-containers.test.ts ua-cards-containers.test.ts ua-cards-model.test.ts ua-cards-navigation-history.test.ts ua-cards-parity-smoke.test.tsx ua-cards-detail-level.test.tsx ua-cards-zoom-expand.test.ts && npm run build` | Cards 回归与前端构建 | 成功，7 个测试文件 30 个测试通过，构建通过 |
| 7 | `scripts/deploy-frontend-cached.sh` | 部署前端到 3000 | 成功，镜像重建，`codescalpel-frontend` 重启 |
| 8 | `docker compose -f deployments/docker-compose.yml ps server frontend` | 检查 live 服务状态 | 成功，frontend Up，server healthy |
| 9 | `curl -I --max-time 10 http://localhost:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards` | 检查前端 HTTP | 成功，HTTP 200 |
| 10 | `frontend-verify` inline puppeteer 脚本 | 真实页面冒烟和 DOM 几何验证 | 成功，展开后 `insideChildCount=7`，console error 0 |
| 11 | `view_image` | 查看 expanded container 截图 | 成功，确认 child package 在 container 内部 |
