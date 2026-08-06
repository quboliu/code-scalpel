# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch && git rev-parse --abbrev-ref HEAD && git rev-parse HEAD` | 确认主 worktree 状态与当前 main commit | 成功；main at `4d281fda`，存在 4 个无关脏文件 |
| 2 | `ps -eo ... --sort=-pcpu` | 排查高 CPU 来源 | 成功；最高 CPU 来自外部 `PublishSpace/Flintmark` chaos 压测 |
| 3 | `pgrep -af 'Runner.Listener|Runner.Worker|...'` | 查找 GitHub Actions runner 进程 | 成功；未发现 runner 进程 |
| 4 | `systemctl list-units --type=service --all \| rg -i 'runner|actions|github|act'` | 查找 runner systemd unit | 成功；runner unit 为 inactive/dead 但 enabled |
| 5 | `sudo -n systemctl disable --now actions.runner...service` | 尝试临时禁用本机 runner 自启动 | 失败；需要 sudo 密码 |
| 6 | `docker stats --no-stream ...` | 检查本仓库 Docker 容器 CPU | 成功；Code Scalpel 容器 CPU 低 |
| 7 | `git worktree add -b feat/ua-cards-native-codegraph-source ... main` | 从当前 main 创建指定 worktree | 成功 |
| 8 | `rg` / `sed` 多次读取 Cards 与 graph API 相关文件 | 现状调研 | 成功 |
| 9 | `grep`/`Read` 研读 `domain_graph*.go` `knowledge_graph*.go` `handler.go` `service.go` `dto.go` `neo4j/client.go` | 镜像后端 domain/knowledge endpoint 合同 | 成功 |
| 10 | `grep`/`Read` 研读 `cardsUaDomainApi/Adapter` `cardsUaKnowledgeApi/Adapter` `cardsUaGraphTypes/Guards` `cardsModel.ts` `CardsGraphPage.tsx` `geojsonApi.ts` | 镜像前端 optional native source + 确认 `buildUaCardsModel` 只读 properties 不读 geometry | 成功 |
| 11 | `grep -n relEdge/symbol/building/district pkg/api/graph/map_geojson.go` | 核对 GeoJSON feature 合同（relEdge source/target=symbolId；symbolKind=originalType）确保 synthetic 桥接对等 | 成功 |
| 12 | 新建后端 `code_graph_types.go` `code_graph_builder.go` `code_graph.go` `code_graph_test.go` + handler 注册路由 | S1 实施 | 成功 |
| 13 | `go build ./pkg/api/graph/` | 后端编译 | 成功，EXIT 0 |
| 14 | `go test ./pkg/api/graph -run 'CardsUaCode\|GetCardsUaCode' -v` | 后端 focused test | 成功，3/3 PASS |
| 15 | `go build ./...` | 全量后端编译 | 成功，EXIT 0 |
| 16 | `go test ./pkg/api/graph -run 'CardsUaDomain\|CardsUaKnowledge'` | 后端 domain/knowledge 回归 | 成功，无回归 |
| 17 | 新增前端 `cardsUaCodeAdapter.ts` `cardsUaCodeApi.ts` + 改 `cardsUaGraphTypes.ts`(加 `CardsUaCodeMeta`/`codeMeta`) `cardsUaGraphGuards.ts`(加 `parseCardsUaCodeGraph`) `CardsGraphPage.tsx`(native-first) | S2+S3 实施 | 成功 |
| 18 | 新增 3 个测试 `ua-cards-code-native-adapter.test.ts` `ua-cards-code-source-api.test.ts` `ua-cards-code-source-fallback.test.tsx` | S2+S3 测试 | 成功 |
| 19 | `npm install`（web/app，node_modules 缺失） | 安装前端依赖 | 成功 |
| 20 | `npx vitest run ua-cards-code-native-adapter ua-cards-code-source-api ua-cards-code-source-fallback` | 前端 focused test（首跑） | 失败 1 例；原因=测试 mock `new Response('',{status:204})` 非法（204 必须 null body），非代码 bug |
| 21 | 修正 204 mock 为 `new Response(null,{status:204})`（两个测试文件）后重跑 | 修复 mock 重验 | 成功，3 文件 14/14 PASS |
| 22 | `npx vitest run ua-cards-graph-contracts domain/knowledge-source-api domain/knowledge-native-adapter desktop-layout-parity dashboard-shell ua-cards-model` | 前端共享文件 + 切片 I 回归 | 成功，8 文件 33/33 PASS |
| 23 | `npm run build` | Next.js 生产构建（TS + ESLint 门禁） | 成功，`✓ Compiled successfully`，EXIT 0；仅既有 warning，新文件零新增 warning |
