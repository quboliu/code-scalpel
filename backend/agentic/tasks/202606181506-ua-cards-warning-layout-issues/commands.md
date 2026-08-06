# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` / `git status --short --branch` | 生成任务号并确认工作区 | 成功，任务号 `202606181506`，工作区干净 |
| 2 | `sed -n ...cardsDomainElkLayout.ts CardsDomainGraphCanvas.tsx CardsGraphView.tsx locales.ts UA WarningBanner.tsx UA DomainGraphView.tsx` | 阅读本地领域 layout、WarningBanner 接线和 UA 对照实现 | 成功 |
| 3 | `apply_patch` | 创建需求、现状、设计、验证、交付和命令记录 | 成功 |
| 4 | `apply_patch` | 新增运行时 issue 合并工具、领域布局 issue 返回、GraphCanvas 上抛与 WarningBanner 汇总接线，并补充测试 | 成功 |
| 5 | `npm run test -- src/__tests__/codesets/ua-cards-runtime-issues.test.ts src/__tests__/codesets/ua-cards-warning-banner.test.tsx src/__tests__/codesets/ua-cards-domain-mode.test.ts` | 执行 Cards 告警与领域模式相关单元测试 | 成功，3 个测试文件、7 个测试通过 |
| 6 | `npx tsc --noEmit` | TypeScript 类型检查 | 成功 |
| 7 | `npm run build` | 前端生产构建 | 成功，存在既有 ESLint warning |
| 8 | `sed -n ... web/app/Dockerfile web/app/.dockerignore deployments/docker-compose.yml` / `rg -n ...` | 回答用户关于依赖重复安装的问题，核查当前 Docker 构建依赖层与 compose 配置 | 成功，确认 `npm ci` 层在本次部署中重新执行 |
| 9 | `docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend` | 重新构建并部署 3000 前端 | 成功，`codescalpel-frontend` 已启动 |
| 10 | `docker compose -f deployments/docker-compose.yml ps frontend` | 检查前端容器状态 | 成功，容器 `Up`，端口映射到 3000 |
| 11 | `curl -I --max-time 10 http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards` | 检查 Cards 页面 HTTP 可达性 | 成功，返回 `HTTP/1.1 200 OK` |
| 12 | `frontend-verify` | 真实浏览器验证 Cards 结构视图与领域视图渲染、WarningBanner 正常路径无误报、console error 门禁 | 成功，结构视图 8 节点/6 边/0 告警，领域视图 8 节点/28 边/0 告警，console error 0 |
| 13 | `view_image /tmp/ua-cards-warning-layout-issues.png` | 查看真实浏览器截图 | 成功，领域视图正常渲染 |
| 14 | `apply_patch` | 补充验证记录、交付总结和命令记录 | 成功 |
| 15 | `git diff --check` / `git diff --stat` / `git status --short --branch` | 提交前检查差异和工作区状态 | 成功，`git diff --check` 无输出 |
| 16 | `git add ...` / `git commit -m "feat(graph): 汇总 Cards 运行时布局告警" -m "task: 202606181506-ua-cards-warning-layout-issues"` | 提交本任务改动 | 成功 |
| 17 | `git add ...commands.md` / `git commit --amend --no-edit` | 将命令记录补入同一提交 | 成功 |
| 18 | `git push origin main` | 推送本任务提交到远端 main | 成功 |
