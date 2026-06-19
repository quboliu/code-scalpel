# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 获取 task-id 时间前缀 | 成功；得到 `202606191312` |
| 2 | `sed -n ... CardsGraphPage.tsx / cardsUaKnowledgeApi.ts` | 阅读 knowledge source fetch 与页面装配 | 成功；确认 status 在 page 层丢弃 |
| 3 | `rg -n "nativeKnowledge|knowledgeSource|fallback|domainModeBadge" ...` | 查找 source provenance 与 badge 现状 | 成功；确认没有 Knowledge source badge |
| 4 | `mkdir -p agentic/tasks/202606191312-ua-cards-knowledge-source-badge` | 创建任务目录 | 成功 |
| 5 | `apply_patch` | 创建任务文档 | 成功 |
| 6 | `apply_patch` | 新增 source badge helper、status 透传、Knowledge badge UI、locale、样式和测试 | 成功 |
| 7 | `npm test -- ua-cards-knowledge-source-badge.test.ts` | 运行 Knowledge source badge focused 单测 | 成功；1 个测试文件 / 3 个测试通过 |
| 8 | `npm run build` | 本地 Next.js production build | 成功；存在仓库既有 lint warning，无构建错误 |
| 9 | `scripts/deploy-frontend-cached.sh` | 构建并部署前端镜像到 3000 | 成功；`codescalpel-frontend` 重建并启动 |
| 10 | `curl -s -o /tmp/cs-frontend-root.html -w '%{http_code}\n' http://localhost:3000` | 检查 3000 可达性 | 成功；返回 `200` |
| 11 | `docker ps --format ... | rg 'codescalpel-(frontend|server|postgres|neo4j)'` | 检查相关容器状态 | 成功；frontend up，server/postgres/neo4j healthy |
| 12 | `CS_BASE_URL=... CS_EMAIL=... CS_PASSWORD=... node scripts/verify-ua-cards-parity.cjs` | 桌面端 Cards 真实浏览器冒烟 | 成功；Knowledge 节点 `2148`，console error `0` |
| 13 | `CS_VIEWPORT=390x844 CS_BASE_URL=... CS_EMAIL=... CS_PASSWORD=... node scripts/verify-ua-cards-parity.cjs` | 移动端 Cards 真实浏览器冒烟 | 成功；Knowledge 节点 `2148`，console error `0` |
| 14 | `CS_BASE_URL=... node <<'NODE' ... ua-cards-knowledge-source-badge ... NODE` | 验证 Knowledge source badge 真实渲染 | 成功；`tone=native`，文案含 `UA native` 与 `2148 节点 / 4593 边`，console error `0` |
