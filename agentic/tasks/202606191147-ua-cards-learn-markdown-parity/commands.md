# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，输出 `202606191147` |
| 2 | `mkdir -p agentic/tasks/202606191147-ua-cards-learn-markdown-parity` | 创建任务目录 | 成功 |
| 3 | `npm run test -- src/__tests__/codesets/ua-cards-learn-panel-parity.test.tsx` | Learn 面板 focused test | 成功，1 个测试文件，4 个测试通过 |
| 4 | `npm run test -- src/__tests__/codesets/ua-cards-learn-panel-parity.test.tsx src/__tests__/codesets/ua-cards-project-overview-parity.test.tsx src/__tests__/codesets/ua-cards-parity-smoke.test.tsx` | Cards 相关对标测试 | 成功，Vitest 实际匹配 2 个测试文件，6 个测试通过 |
| 5 | `npm run build` | 前端生产构建验证 | 成功；存在仓库既有 ESLint warning |
| 6 | `scripts/deploy-frontend-cached.sh` | 部署前端到 3000 | 成功，容器重建并启动 |
| 7 | `curl -s -o /tmp/cards-http-check.out -w '%{http_code}\n' .../graph?view=cards` | 3000 HTTP 检查 | 成功，返回 200 |
| 8 | `frontend-verify withPage` | 真实浏览器验证 Cards Learn tour 与 Markdown 容器 | 成功，console error 0，截图 `/tmp/ua-cards-learn-markdown-live.png` |
