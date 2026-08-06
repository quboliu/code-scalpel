# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，输出 `202606191207` |
| 2 | `mkdir -p agentic/tasks/202606191207-ua-cards-worker-merge-validation` | 创建任务目录 | 成功 |
| 3 | `git rebase main`（两个 worker worktree） | 将 worker 分支重放到最新 main | 成功 |
| 4 | `git merge --ff-only feat/ua-cards-live-smoke-gate` | 合入 live smoke worker | 成功 |
| 5 | `git rebase main`（Overview worktree） | 将 Overview 分支重放到包含 smoke 的 main | 成功 |
| 6 | `git merge --ff-only feat/ua-cards-overview-meta-polish` | 合入 Overview worker | 成功 |
| 7 | `node --check scripts/verify-ua-cards-parity.cjs` | smoke 脚本语法检查 | 成功 |
| 8 | `node scripts/verify-ua-cards-parity.cjs --help` | smoke 脚本帮助输出检查 | 成功 |
| 9 | `CS_BASE_URL=http://localhost:3000 CS_API_URL=http://localhost:8080/api/v1 CS_CODESET_ID=dry-run node scripts/verify-ua-cards-parity.cjs --dry-run` | smoke 脚本 dry-run | 成功 |
| 10 | `npm run test -- src/__tests__/codesets/ua-cards-model.test.ts src/__tests__/codesets/ua-cards-diff-summary-panel.test.tsx src/__tests__/codesets/ua-cards-onboarding-dismiss-parity.test.tsx src/__tests__/codesets/ua-cards-learn-panel-parity.test.tsx` | Cards 集成 focused tests | 成功，4 个测试文件，21 个测试通过 |
| 11 | `npm run build` | 前端生产构建验证 | 成功；存在仓库既有 ESLint warning |
| 12 | `scripts/deploy-frontend-cached.sh` | 部署合并后的前端到 3000 | 成功，容器重建并启动 |
| 13 | `curl -s -o /tmp/cards-worker-merge-http-check.out -w '%{http_code}\n' .../graph?view=cards` | 3000 HTTP 检查 | 成功，返回 200 |
| 14 | `node scripts/verify-ua-cards-parity.cjs` | 新增 live smoke 脚本首跑 | 失败；文件树默认折叠导致文件节点计数误判，Knowledge DOM click 等待超时 |
| 15 | `node --check scripts/verify-ua-cards-parity.cjs && node scripts/verify-ua-cards-parity.cjs --dry-run` | 修正后脚本语法与 dry-run 验证 | 成功 |
| 16 | `node scripts/verify-ua-cards-parity.cjs` | 修正后 live smoke | 成功，10 个检查全部通过，console error 0 |
