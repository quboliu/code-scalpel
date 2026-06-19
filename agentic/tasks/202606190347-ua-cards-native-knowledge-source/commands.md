# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，输出 `202606190347` |
| 2 | `git status --short --branch` | 检查当前分支和脏文件 | 成功，确认在 `main`，仅有两个既有无关脏文件 |
| 3 | `rg "graph/map/geojson" -n internal cmd web/app --glob '!web/app/tsconfig.tsbuildinfo'` | 调研现有 map geojson 引用 | 成功，当前只发现前端 helper 引用 |
| 4 | `rg "knowledge" -n internal cmd web/app/src/app web/app/src/lib --glob '!web/app/tsconfig.tsbuildinfo' \| head -200` | 调研现有 knowledge 相关实现 | 成功，定位 Cards Knowledge 前端模块和 adapter |
| 5 | `mkdir -p agentic/tasks/202606190347-ua-cards-native-knowledge-source` | 创建任务目录 | 成功 |
| 6 | `multi_agent_v1.spawn_agent` | 并行只读调研后端/前端现有 Knowledge Graph 接口边界 | 已启动 explorer `Ramanujan` |
| 7 | `npm test -- src/__tests__/codesets/ua-cards-knowledge-source-api.test.ts src/__tests__/codesets/ua-cards-parity-smoke.test.tsx src/__tests__/codesets/ua-cards-knowledge-native-adapter.test.ts src/__tests__/codesets/ua-cards-knowledge-graph-prototype.test.tsx` | 运行前端目标测试 | 首次通过，4 文件 / 17 测试 |
| 8 | `npx tsc --noEmit` | TypeScript 检查 | 首次失败，测试 mock fetch 未声明参数导致 tuple 推断为空 |
| 9 | `npm run lint` | 前端 lint | 通过，仅仓库既有 warning |
| 10 | `npx tsc --noEmit` | 修正测试签名后重跑 TypeScript | 通过 |
| 11 | `npm test -- src/__tests__/codesets/ua-cards-knowledge-source-api.test.ts src/__tests__/codesets/ua-cards-parity-smoke.test.tsx src/__tests__/codesets/ua-cards-knowledge-native-adapter.test.ts src/__tests__/codesets/ua-cards-knowledge-graph-prototype.test.tsx` | 重跑前端目标测试 | 通过，4 文件 / 17 测试 |
| 12 | `scripts/deploy-frontend-cached.sh` | 构建并部署前端到 3000 | 成功，使用缓存依赖镜像 |
| 13 | `frontend-verify` inline puppeteer | 首次真实浏览器验证 Knowledge 视图 | 失败，脚本使用了当前 puppeteer 不支持的 `page.waitForTimeout` |
| 14 | `frontend-verify` inline puppeteer | 第二次真实浏览器验证 Knowledge 视图 | 失败，等待了只在测试 mock 中存在的 `cards-knowledge-react-flow` test id |
| 15 | `frontend-verify` inline puppeteer | 第三次真实浏览器验证 Knowledge 视图 | 失败，业务可回退但浏览器记录两个 404 console error |
| 16 | `gofmt -w pkg/api/graph/knowledge_graph.go pkg/api/graph/knowledge_graph_test.go pkg/api/graph/handler.go && go test ./pkg/api/graph -run 'TestGetCardsUaKnowledgeGraph\|TestRebuildProjectLayoutRequiresOwner'` | 格式化并运行后端目标测试 | 通过 |
| 17 | `docker compose -f deployments/docker-compose.yml up -d --build server` | 重建并重启后端 server，使 204 endpoint 生效 | 成功 |
| 18 | `curl ... /graph/knowledge` | 验证原生 Knowledge 占位端点 | 成功，返回 204 且 body 为空 |
| 19 | `frontend-verify` inline puppeteer | 重启后第一次真实浏览器验证 | 失败，map/geojson 冷启动请求超时后 500，页面未进入 ready |
| 20 | `curl ... /graph/map/geojson` | 复查 map/geojson 是否恢复 | 成功，200，约 7.15 秒，返回 GeoJSON |
| 21 | `frontend-verify` inline puppeteer | 最终真实浏览器验证 | 通过，1984 节点 / 4733 边，warning=false，console error=0 |
| 22 | `go test ./pkg/api/graph` | 后端 graph package 回归测试 | 通过 |
| 23 | `git diff --check` | 检查空白错误 | 通过 |
| 24 | `gofmt -w pkg/api/graph/knowledge_graph.go && go test ./pkg/api/graph` | 收紧后端 service 签名后重跑格式化与回归测试 | 通过 |
