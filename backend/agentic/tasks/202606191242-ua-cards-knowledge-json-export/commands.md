# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n ... CardsHeader.tsx / CardsExportMenu.tsx / cardsExportPayloads.ts / ua-cards-export-menu.test.ts` | 阅读导出菜单和 payload 实现 | 成功；确认 JSON 导出只走 outer ReactFlow |
| 2 | `rg -n "CardsExportMenu|buildCardsCurrentGraphExport|nativeKnowledge|knowledgeGraph" ...` | 查找 export 与 knowledge graph 调用链 | 成功；确认 Header/MobileControls 未传入 knowledge graph |
| 3 | `mkdir -p agentic/tasks/202606191242-ua-cards-knowledge-json-export` | 创建任务目录 | 成功 |
| 4 | `apply_patch` | 创建任务文档 | 成功 |
| 5 | `apply_patch` | 修改 Knowledge JSON export 代码与单测 | 成功 |
| 6 | `npm test -- ua-cards-export-menu.test.ts` | 运行导出菜单 focused 单测 | 成功；1 个测试文件 / 8 个测试通过 |
| 7 | `npm run build` | 本地 Next.js production build | 成功；存在仓库既有 lint warning，无构建错误 |
| 8 | `scripts/deploy-frontend-cached.sh` | 构建并部署前端镜像到 3000 | 成功；`codescalpel-frontend` 重建并启动 |
| 9 | `curl -s -o /tmp/cs-frontend-root.html -w '%{http_code}\n' http://localhost:3000` | 检查 3000 可达性 | 成功；返回 `200` |
| 10 | `docker ps --format ... | rg 'codescalpel-(frontend|server|postgres|neo4j)'` | 检查相关容器状态 | 成功；frontend up，server/postgres/neo4j healthy |
| 11 | `CS_BASE_URL=... CS_EMAIL=... CS_PASSWORD=... node scripts/verify-ua-cards-parity.cjs` | 桌面端 Cards 真实浏览器冒烟 | 成功；Knowledge 节点 `2148`，console error `0` |
| 12 | `CS_VIEWPORT=390x844 CS_BASE_URL=... CS_EMAIL=... CS_PASSWORD=... node scripts/verify-ua-cards-parity.cjs` | 移动端 Cards 真实浏览器冒烟 | 成功；Knowledge 节点 `2148`，console error `0` |
| 13 | `CS_BASE_URL=... node <<'NODE' ... waitForSelector('[data-testid="ua-cards-knowledge-node"]') ... NODE` | 初次验证 Knowledge JSON 下载 | 失败；临时脚本 selector 写错，真实 DOM 为 `cards-knowledge-node-*` |
| 14 | `CS_BASE_URL=... node <<'NODE' ... waitForSelector('[data-testid^="cards-knowledge-node-"]') ... NODE` | 验证 Knowledge 模式 Graph JSON 下载内容 | 成功；下载 `code-scalpel-cards-knowledge-graph.json`，`kind=knowledge`，节点 `2148`，边 `4593`，无运行时索引 |
| 15 | `node .agents/skills/frontend-verify/verify.cjs shot /codesets/.../graph?view=cards /tmp/ua-cards-knowledge-export-live.png` | 真实前端截图与 console error 检查 | 成功；截图已保存，console error `0` |
| 16 | `view_image /tmp/ua-cards-knowledge-export-live.png` | 查看截图 | 成功；确认页面渲染，截图中出现 onboarding 遮罩 |
