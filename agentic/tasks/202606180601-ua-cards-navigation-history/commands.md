# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，`202606180601` |
| 2 | `sed ... useCardsNavigation.ts / CardsGraphView.tsx` | 阅读当前 Cards 导航实现 | 成功 |
| 3 | `rg ... backTo / activeLayerId / activePackageId` | 搜索返回和导航相关调用点 | 成功 |
| 4 | `sed ... CardsHeader.tsx / CardsBreadcrumb.tsx` | 阅读 Header 和 breadcrumb UI | 成功 |
| 5 | `apply_patch` | 创建任务需求、现状、设计、验证、交付和命令文档 | 成功 |
| 6 | `apply_patch` | 新增 `cardsNavigationHistory.ts`、接入 `useCardsNavigation`、Header 增加“上一步”、补单测和文案 | 成功 |
| 7 | `apply_patch` | 简化 `goHistoryBack`，避免在 state updater 中塞异步副作用 | 成功 |
| 8 | `git diff --check` | 检查补丁格式 | 成功 |
| 9 | `cd web/app && npm run test -- ua-cards-navigation-history` | 运行导航历史纯函数单测 | 成功，1 个测试文件、3 个测试通过 |
| 10 | `cd web/app && NEXT_TELEMETRY_DISABLED=1 npm run build` | 前端生产构建 | 成功，仅有既有 lint warning |
| 11 | `docker compose -f deployments/docker-compose.yml build frontend && docker compose -f deployments/docker-compose.yml up -d --no-deps frontend && curl -I ...graph?view=cards` | 构建并部署 frontend 到 3000，验证 HTTP 状态 | 成功，frontend Up，HTTP 200；输出中有既有 Node engine / npm audit / lint warning |
| 12 | `frontend-verify navigation history probe` | 真实浏览器验证 overview -> layer -> package -> file 后连续“上一步”恢复上下文 | 成功，三次返回到 package / layer / overview，Console errors 为 0，截图 `/tmp/ua-cards-navigation-history.png` |
| 13 | `view_image` | 查看真实浏览器截图 | 成功，无明显布局错位 |
| 14 | `apply_patch` | 补齐验证和交付文档 | 成功 |
| 15 | `git diff --check && git status --short --branch && git check-ignore -v agentic/references/understand-anything` | 提交前检查补丁、变更范围和 UA symlink 忽略状态 | 成功 |
