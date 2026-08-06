# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `pwd && date +%Y%m%d%H%M && wc -l docs/onboarding/前端篇.md docs/onboarding/后端篇.md docs/onboarding/README.md` | 确认仓库位置、任务时间和三份文档行数 | 成功；三份文档共 533 行 |
| 2 | `git status --short` | 确认工作区状态 | 成功；`docs/onboarding/` 为未跟踪目录 |
| 3 | `rg --files web/app/src cmd internal pkg proto docs/onboarding agentic/tasks/202603100322-_template` | 建立前后端源码和文档文件清单 | 成功 |
| 4 | `nl -ba docs/onboarding/前端篇.md` / `后端篇.md` / `README.md` | 带行号通读被审文档 | 成功 |
| 5 | `sed` / `nl` 读取 `web/app/package.json`、`providers.tsx`、`layout.tsx`、`next.config.js`、`tsconfig.json`、`tailwind.config.js`、`vitest.config.ts` | 核对前端依赖版本、Provider、字体样式、配置与测试设置 | 成功 |
| 6 | `find web/app/src/stores ...`、`find web/app/src/hooks ...`、`find web/app/src/components ...`、`find web/app/src/app/(dashboard) ...`、`find web/app/src/__tests__ ...` | 核对 store/hook/component 数量、dashboard 路由和测试文件数量 | 成功 |
| 7 | `rg -n "PlateEditor|MarkdownLiveEditor|view mode|Live Preview|Source|Reading|Diff|Diff" web/app/src/components web/app/src/app/(dashboard)` | 搜索文档编辑断言 | 失败；shell 未转义括号路径，已记录并改用带引号路径重跑 |
| 8 | `rg -n "PlateEditor|MarkdownLiveEditor|Live Preview|Source|Reading|Diff|viewMode|mode" web/app/src/components 'web/app/src/app/(dashboard)'` | 重跑文档编辑断言搜索 | 成功 |
| 9 | `rg -n "ReactFlow|@xyflow/react|G6|@antv/g6|engine=g6|ssr: false|dynamic\\(" web/app/src/app web/app/src/components` | 核对图谱双引擎、React Flow/G6 与 dynamic import | 成功 |
| 10 | `rg -n "localStorage\\.getItem\\('token'\\)|localStorage\\.setItem\\('token'\\)|credentials|Authorization:|Bearer" web/app/src/lib/api.ts web/app/src/stores/useAuthStore.ts` | 核对 token 存储、Bearer 注入和 credentials 断言 | 成功 |
| 11 | `wc -l` / `wc -c` 针对 `api.ts`、`useAdvisorStore.ts`、`useTaskStore.ts` | 核对约 4000 行和约 22KB 断言 | 成功 |
| 12 | `rg -n "fetch\\(|XMLHttpRequest|EventSource|axios|resolveApiBase|NEXT_PUBLIC_API_URL" web/app/src --glob '!lib/api.ts'` | 核对 `api.ts` 是否为唯一后端通道 | 成功；发现多处直接 fetch |
| 13 | `find cmd ...`、`find internal/models ...` | 核对后端入口和模型文件数 | 成功；入口清单属实，models Go 文件 38 个 |
| 14 | `nl -ba pkg/queue/postgres_queue.go`、`pkg/queue/listener.go` | 核对队列常量、SKIP LOCKED、LISTEN/NOTIFY | 成功 |
| 15 | `nl -ba pkg/analyzer/router.go` 与 `rg EngineFlags...` | 核对语言引擎路由与 EngineFlags | 成功；发现 `JavaEngine` 漂移 |
| 16 | `nl -ba proto/ir/v1/analysis.proto` | 核对 IR NodeType/EdgeType 枚举 | 成功 |
| 17 | `nl -ba internal/config/config.go` 与 `rg WorkerConfig|EmbeddingConfig|... internal/config README.md .env.example docker-compose*.yml` | 核对配置分组、Embedding 默认值和 LLM env | 部分失败；`.env.example`、根目录 `docker-compose*.yml` 不存在；输出仍显示 `EmbeddingConfig` 与 README 证据 |
| 18 | `nl -ba pkg/api/router.go`、`pkg/api/middleware/cors.go`、`pkg/api/middleware/auth.go`、`rg RegisterRoutes` | 核对 API 总入口、中间件和模块注册 | 成功 |
| 19 | `for f in pkg/api/...; do rg RegisterRoutes/Group/GET/POST...; done` | 核对各 API handler 前缀与端点 | 成功 |
| 20 | `nl -ba pkg/agent/loop.go`、`compact.go`、`compact_micro.go`、`find/nl pkg/agent/contextmanager` | 核对 Agent 三模式和压缩策略 | 成功 |
| 21 | `nl -ba pkg/rag/retriever.go`、`pkg/rag/pipeline.go` | 核对 RAG 检索路径和并发语义 | 成功；发现不是三路并发 |
| 22 | `nl -ba cmd/server/main.go`、`cmd/worker/main.go` 与相关 `rg` | 核对启动装配、worker 模式、GraphWriteLimiter、指纹/洞察/embedding | 成功 |
| 23 | `find pkg/analyzer ...`、`find pkg/graph ...`、`rg WriteIR|GraphWriteLimiter|vocab...` | 核对分析器目录、Neo4j 写入和 vocab 约束 | 成功 |
| 24 | `rg --files | rg 'docker-compose|README|CONTEXT|CLAUDE|docs/access-pages|docs/adr'`、`nl -ba README.md CONTEXT.md` | 核对 onboarding README 相关链接、v1.0 和根 README 断言 | 成功 |
| 25 | `python3` 脚本只读解析 `deployments/docker-compose.yml` 服务名 | 初次核对 compose 服务数 | 成功；得到 26 个服务。后续已用 awk 复核 |
| 26 | `awk ... deployments/docker-compose.yml | tee /tmp/code-scalpel-compose-services.txt | wc -l` | 用 shell 复核 compose 服务数 | 成功；26 个服务 |
| 27 | `mkdir -p agentic/tasks/202606042236-onboarding-doc-fact-review` | 创建本次任务目录 | 成功 |
| 28 | `apply_patch` | 写入 `_codex-review.md` 与任务文档 | 成功 |
| 29 | `wc -l docs/onboarding/_codex-review.md agentic/tasks/202606042236-onboarding-doc-fact-review/...` | 核对报告与任务文档已落盘 | 成功；报告 260 行，任务文档合计 42 行 |
| 30 | `git status --short docs/onboarding agentic/tasks/202606042236-onboarding-doc-fact-review` | 核对变更范围 | 成功；仅显示 onboarding 未跟踪目录与本任务目录 |
| 31 | `rg -n "^### Finding|^## 已核实|CRITICAL|MAJOR|MINOR|UNVERIFIABLE" docs/onboarding/_codex-review.md` | 核对报告结构与 findings 统计 | 成功；18 条 findings，含已核实清单 |
