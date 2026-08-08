# 命令记录

> task-id: `202608080800-interview-deep-dive-series`
>
> 用途：记录“项目源码级面试深度剖析系列”调研、撰写与验证期间的命令和工具调用。

## 2026-08-08

1. `pwd && rg --files -g 'AGENTS.md' -g 'CLAUDE.md' -g 'commands.md' -g '!data/**' -g '!code-scalpel/data/**'`
   - 结果：成功；输出因历史任务内含大量 `commands.md` 而截断，后续改用精确路径。
2. `apply_patch`
   - 结果：新建本命令记录。
3. `sed -n '1,260p' AGENTS.md && sed -n '1,260p' code-scalpel/backend/AGENTS.md && sed -n '1,80p' CLAUDE.md`
   - 目的：读取工作区与后端补充规则。
4. `rg --files code-scalpel/frontend | rg '(^|/)(AGENTS|CLAUDE)\\.md$'`
   - 目的：发现正式前端的子目录规则。
5. `update_plan`
   - 结果：建立“旧稿审计 → 源码事实 → 运行证据 → 分卷方案 → 确认后撰写”计划。
6. `wc -l code-scalpel/backend/AGENTS.md code-scalpel/frontend/CLAUDE.md && sed -n '240,520p' code-scalpel/backend/AGENTS.md && sed -n '1,260p' code-scalpel/frontend/CLAUDE.md`
   - 目的：补读后端规则尾部与前端专属规则。
7. `rg --files code-scalpel | awk -F/ 'NF <= 3 {print}' | sort && rg --files '研究笔记' | sort`
   - 结果：成功；确认现有 Kimi 版共 6 篇 Markdown 正文。
8. `git status --short --branch`
   - 结果：当前为 `main` 跟踪 `origin/main`；仅本任务目录未跟踪。
9. `wc -l -w '研究笔记'/kimi版/*.md && rg -n '^(#|>.*(源码|证据|结论)|.*(MySQL|PostgreSQL|Redis|Kafka|RabbitMQ|Gin|GORM|Asynq|WebSocket|SSE|Kubernetes))' '研究笔记'/kimi版/*.md`
   - 目的：统计旧稿体量、目录结构、证据形式和高风险技术断言。
10. `sed -n` 分段读取 `研究笔记/kimi版/01..06-*.md`
    - 目的：逐篇审计旧稿的项目事实、深度、面试可用性与重复度。
11. `wc -c '研究笔记'/kimi版/0[1-6]-*.md`
    - 结果：6 篇正文合计 130,667 字节；整体是高密度答题卡，不是循序渐进的源码剖析教材。
12. `sed -n '1,360p' .../01-*.md` 与 `sed -n '1,220p' .../02-*.md`
    - 结果：完成全景稿全文与核心技术稿前半审读；初步问题是业务链路、调用栈、原理教学和证据分级不足。
13. `sed -n '1,260p' backend/go.mod && sed -n '1,260p' frontend/package.json`
    - 目的：以锁定依赖为准核实真实技术栈与版本。
14. `rg --files backend/{cmd,internal,pkg} | ...`
    - 目的：盘点可执行进程、业务包、内部基础设施和测试分布。
15. `rg --files backend/deployments frontend/e2e | sort`
    - 目的：发现部署拓扑、监控配置与前端系统测试入口。
16. `rg -n 'gin\\.(New|Default)|func (NewRouter|SetupRouter|buildInfra|buildServices|wireBackReferences)|\\.Use\\(' backend/cmd/server backend/pkg/api`
    - 目的：定位 Gin 实例化、中间件链、路由装配与显式依赖注入入口。
17. `rg -n '^type [A-Za-z][A-Za-z0-9_]* struct' backend/internal/models backend/pkg/queue backend/pkg/cache backend/pkg/ratelimit`
    - 目的：建立数据模型、队列、缓存和限流对象清单。
18. `rg -n 'services:|^[[:space:]]{2}[a-zA-Z0-9_-]+:|image:|build:|ports:|healthcheck:' backend/deployments/docker-compose.yml backend/deployments/docker-compose.ha.yml backend/deployments/docker-compose.prod.yml`
    - 目的：从 Compose 源文件核实单机、HA 和生产部署拓扑，不依赖旧稿计数。
19. `nl -ba backend/cmd/server/main.go | sed -n '1,300p'`
    - 目的：还原配置、数据库、缓存、图库、对象存储、路由和 HTTP Server 的启动/停止时序。
20. `nl -ba backend/pkg/api/router.go | sed -n '1,280p'`
    - 目的：还原 Gin 中间件顺序、路由分组、限流位置和健康检查。
21. `rg --files code-scalpel/docs/assets/screenshots | sort`
    - 目的：核实可复用的真实产品截图，避免旧稿断链。
22. `nl -ba backend/internal/database/postgres.go | sed -n '1,260p'`
    - 目的：核实 GORM/pgx 连接、连接池与日志参数。
23. `nl -ba backend/internal/migrate/registry.go | sed -n '1,300p'`
    - 目的：核实模型迁移账本、AutoMigrate 边界与实际表集合。
24. `nl -ba backend/internal/models/{job,analysis_run,project,user,user_session,platform_event}.go`
    - 目的：抽取核心表结构、索引标签、唯一约束和状态字段。
25. `rg -n 'MigrateJobQueueFairness|idx_jobs|CREATE.*INDEX.*jobs|SKIP LOCKED|FOR UPDATE' backend/internal/bootstrap backend/pkg/queue backend/pkg/worker`
    - 目的：以迁移 SQL 与队列实现交叉核对 job 索引、公平性和锁语义。
26. `nl -ba backend/pkg/queue/postgres_queue.go | sed -n '1,380p'`
    - 目的：还原入队、领取、心跳、成功/失败、僵尸回收与重试退避。
27. `nl -ba backend/pkg/queue/listener.go | sed -n '1,300p'`
    - 目的：核实 LISTEN/NOTIFY 唤醒路径与断线重连语义。
28. `nl -ba backend/internal/bootstrap/migrate_job_queue_fairness.go | sed -n '1,180p'`
    - 结果：只回填 `queue_lane`，未修改 Dequeue 排序或索引；旧稿没有揭示“公平性元数据已有、调度语义尚未接入”的差距。
29. `nl -ba backend/pkg/cache/{redis,singleflight}.go | sed -n ...`
    - 目的：核实 Redis key、TTL jitter、Noop 降级与 singleflight 防击穿机制。
30. `nl -ba backend/pkg/ratelimit/{store,inprocess,redis}.go | sed -n ...`
    - 目的：核实进程内/分布式令牌桶、Lua 原子性和 Redis 失效降级语义。
31. `rg -n 'cacheClient|GetTree|GetContent|DeleteTree|DeleteContent|singleflight|Redis' backend/pkg/api/space backend/pkg/cache`
    - 目的：把缓存通用组件映射到 Space 业务真实读写链路。
32. `nl -ba backend/deployments/docker-compose.ha.yml | sed -n '1,520p'`
    - 目的：核实 MinIO 分布式集群、Redis Sentinel、PgBouncer 与应用层环境变量的实际接线。
33. `nl -ba backend/pkg/api/space/service.go | sed -n '220,340p;630,740p'` 与 `backend/pkg/cache/noop.go`
    - 结果：确认 tree 用 cache-aside + singleflight + 二次检查 + commit 后 DEL；revision 因不可变而用 5 分钟长 TTL；Redis 缺席时功能不丢失。
34. `rg --files backend/pkg/api/middleware frontend/src/app frontend/src/lib | rg '(middleware|api/cs|auth|session|csrf|sse)'`
    - 目的：定位 HTTP 中间件、BFF、认证与 SSE 透传实现。
35. `rg -n 'HttpOnly|SameSite|csrf|CSRF|SESSION|session|Bearer|Authorization|text/event-stream|x-accel-buffering' frontend/src backend/pkg/api/middleware`
    - 目的：交叉核对旧稿对 Cookie session、CSRF、Bearer JWT 和 SSE proxy 的断言。
36. `nl -ba frontend/src/app/api/cs/[...path]/route.ts frontend/src/lib/server/{authSessionProxy,session,csrf}.ts`
    - 目的：还原 BFF 如何从 HttpOnly cookie 取 session token、校验双提交 CSRF、注入 Bearer header 并透传 SSE。
37. `nl -ba backend/pkg/api/middleware/{auth,request_id,error_envelope,logger,tracing,metrics,cors,rate_limit}.go`
    - 目的：完整建立 Gin middleware 的进入/退出顺序、Context 传值、错误收口、观测与认证链路。
38. `rg --files backend/pkg/{worker,analyzer,graph/neo4j,ir,ircontract} backend/proto | sort`
    - 目的：建立“源码归档 → 分析引擎 → IR 契约 → Neo4j”链路的源文件地图。
39. `rg -n 'func .*?(Run|Process|ProcessJob|Analyze|Execute|WriteIR|WriteIRIncrementalScoped|Validate)|MarkSuccess|MarkFailed|NotifyJobCompleted' backend/cmd/worker backend/pkg/worker backend/pkg/analyzer backend/pkg/graph/neo4j backend/pkg/ircontract`
    - 目的：定位 worker 生命周期、分析执行、语义校验和图写入的核心调用点。
40. `rg -n 'type (Engine|Runner|Broadcaster|ContextManager)|func .*?(Run|Execute|Loop|Compact|Subscribe|Publish|Cancel)|max_tokens|tool_use|text_delta|session_done' backend/pkg/agent`
    - 目的：定位统一 Agent Harness 的 tool-use 循环、上下文管理、SSE 广播和取消语义。
41. `nl -ba backend/pkg/worker/worker.go | sed -n '250,470p;730,940p'`
    - 目的：还原动态 worker 池、任务执行/重试、成功标记、事件通知与后置派生任务。
42. `nl -ba backend/pkg/worker/incremental_executor.go | sed -n '1,210p;260,380p;390,620p'`
    - 目的：还原项目 advisory lock、源码下载解压、引擎执行、指纹决策、IR 写图和 CAS 最新指针。
43. `nl -ba backend/pkg/graph/neo4j/writer.go | sed -n '1,360p'`
    - 目的：核实 Neo4j 批量大小、scope merge key、三阶段写入与墓碑删除语义。
44. `nl -ba backend/proto/ir/v1/analysis.proto | sed -n '1,360p'` 与 `backend/pkg/ircontract/invariants.go`
    - 目的：核实跨语言 IR 的节点/边/证据契约与 fail-closed 不变式。
45. `nl -ba backend/pkg/worker/incremental_executor.go | sed -n '108,178p;280,370p;520,620p'`
    - 目的：补读上次并行输出被截断的 Full/Skip 事务边界、决策函数与写图函数。
46. `nl -ba backend/pkg/graph/neo4j/writer.go | sed -n '1,190p;254,330p;380,620p'`
    - 目的：补读上次并行输出被截断的 Neo4j 三阶段流程与分批事务实现。
47. `rg --files backend/pkg/agent/contextmanager backend/pkg/agent | rg '(round|loop|engine|broadcaster|session|context|compact|token|trajectory)\\.go$'`
    - 目的：精确缩小 Agent Harness 审读范围。
48. `nl -ba backend/pkg/agent/broadcaster.go` 与 `round.go` 关键段
    - 目的：还原广播 buffer/drop 策略、迟到订阅者终态补发、tool-use 循环与 max_tokens 续跑。
49. `nl -ba backend/pkg/agent/engine.go | sed -n ...` 与 `session.go`
    - 目的：核实异步 session 启动、所有权校验、取消和持久化状态机。
50. `docker ps --format '{{.Names}}\\t{{.Status}}\\t{{.Ports}}' | sort`
    - 目的：只读核实当前真实部署中哪些容器与健康检查正在运行。
51. `curl --fail-with-body --silent --show-error --max-time 5 http://127.0.0.1:8080/health` 与 `/ready`
    - 目的：以真实 deployed endpoint 核实 liveness/readiness 响应与依赖状态。
52. `curl --silent --show-error --max-time 5 http://127.0.0.1:8080/metrics | rg '^codescalpel_(http_requests_total|http_requests_in_flight|cache_|worker_|graph_)' | sed -n '1,80p'`
    - 目的：抽样验证 Prometheus 指标已在运行端点暴露，不把静态注册误当运行证据。
53. `rg -n 'func \\(r \\*Router\\) (healthCheck|readinessCheck)|func .*Health|/debug/pprof' backend/pkg/api backend/cmd`
    - 目的：定位 liveness/readiness 依赖检查和 pprof 诊断面。
54. `rg --files backend/pkg/{metrics,observability} backend/scripts .github frontend/scripts | sort`
    - 目的：建立指标、trace、备份、CI 和前端质量门的源文件地图。
55. `nl -ba backend/pkg/observability/tracing/{tracing,slog}.go` 与 `rg -n 'NewCounter|NewGauge|NewHistogram|Name:' backend/pkg/metrics`
    - 结果：失败；文件名假设错误，真实文件是 `provider.go` 与 `slog_handler.go`。
56. `sed -n '1,320p' backend/Makefile && sed -n '1,320p' frontend/scripts/gate.sh && rg -n 'make gate|npm run gate|go test|golangci|openapi|coverage' .github/workflows`
    - 目的：核实本地门禁与 CI 的实际命令，不仅转述规范文档。
57. `nl -ba backend/pkg/observability/tracing/{provider,slog_handler}.go` 与 `rg -n 'NewCounter|NewGauge|NewHistogram|Name:' backend/pkg/metrics`
    - 目的：使用精确文件名重试 OTel/slog/metrics 审读。
58. `nl -ba backend/pkg/api/router.go | sed -n '580,700p'`
    - 目的：读取 liveness/readiness 实现，与真实 endpoint 响应交叉验证。
59. `sed -n '1,320p' backend/scripts/gate.sh` 与 `.github/workflows/{ci,security,nightly-e2e}.yml`
    - 结果：确认后端覆盖率棘轮、三二进制构建、安全扫描与每日隔离全栈 e2e；CI 前端门禁不会因 studio 路径自动跑真实 LLM ST，该门只在本地 pre-push 条件触发。
60. `update_plan`
    - 结果：按用户补充要求，Kimi 版不再作为事实源、文章结构或表述素材，改为完全从正式源码和运行证据独立重建。
61. `rg --files backend/docs/perf | rg '(README|baseline|report|result|summary|slo)' | sort`
    - 目的：发现可用的压测基线、容量拐点和 SLO 运行产物。
62. `rg -n 'GOMAXPROCS|GOMEMLIMIT|memory:|cpus:|RLIMIT|Setrlimit|pprof' backend/deployments backend/pkg backend/cmd`
    - 目的：核实 Go 容器调度/内存边界、子进程 sandbox 与 pprof 是否真正暴露。
63. `rg -n -i 'circuit.?breaker|熔断|bulkhead|kafka|rabbitmq|nats|kubernetes|helm|kind: Deployment|kind: Service' backend frontend`
    - 目的：确认熔断、独立 MQ 和 Kubernetes 是已实现能力还是面试演进题。
64. `wc -c backend/docs/perf/reports/*` 与 `sed -n` 读取 2026-05-17 性能基线/综合分析关键段
    - 目的：确认历史压测产物的日期、环境、原始数据指向与可信边界。
65. `jq` 读取 `k6-chat-result.json`、`k6-render-result.json`、`playwright-multi-user.json`、`lighthouse-summary.json` 的顶层结构与核心指标
    - 目的：从原始运行产物而非总结文档取证。
## 66. 尝试读取旧任务模板与命令日志尾部

- 命令：`sed -n ... agentic/tasks/202603100322-_template/{01-requirements,02-current-state,03-design}.md && tail .../commands.md`
- 目的：在落盘需求、现状、设计文档前复用仓库现行模板。
- 结果：失败；`agentic/tasks/202603100322-_template/` 已不存在，后续改为只枚举模板候选，不猜测路径。

## 67. 枚举现存任务模板候选

- 命令：`rg --files agentic/tasks | rg '(^|/)(_template|template|01-requirements\\.md$|02-current-state\\.md$|03-design\\.md$)' | head -n 120`
- 目的：查找现行模板或同名任务文档。
- 结果：无匹配项；本任务将依照根级与后端 `AGENTS.md` 的交付章节要求自行建立文档骨架。

## 68. 枚举 `agentic` 现存文件

- 命令：`rg --files agentic | head -n 160`
- 目的：确认任务体系当前的最小文档形态，并避免扫描正式仓库之外的目录。
- 结果：当前仅有本任务日志及另一个任务的交付文档；不存在可复用的需求、现状、设计模板。

## 69. 建立本任务的需求、现状与设计文档

- 工具：`apply_patch`
- 目的：完成大改动前的“需求 / 现状 / 设计”三步，冻结事实口径与待确认决策；此步骤不写最终文章、不改产品代码。
- 结果：成功；新增 `01-requirements.md`、`02-current-state.md`、`03-design.md`。

## 70. 验证任务文档落盘与工作树范围

- 命令：`wc -l .../{01-requirements.md,02-current-state.md,03-design.md,commands.md} && sed -n '1,40p' .../01-requirements.md && git status --short`
- 目的：确认三份前置文档真实存在、内容可读，且当前写入仅限本任务目录。
- 结果：成功；三份文档分别为 68、104、120 行，工作树只有本任务目录为未追踪状态。

## 71. 更新任务计划状态

- 工具：`update_plan`
- 目的：标记源码盘点与运行核验完成，将“用户确认独立设计”设为当前门禁。
- 结果：成功；正文写作仍为待处理。

## 72. 提交前文档验证

- 命令：`git diff --check && rg ... && git status --short --branch`
- 目的：检查空白错误、必需事实标签、Kimi 引用边界与工作树范围。
- 预期：仅本任务目录有新增文件，无产品源码变更。

## 73. 提交并推送前置研究文档

- 命令：`git add agentic/tasks/202608080800-interview-deep-dive-series && git commit ... && git push`
- 目的：按仓库约定保存本轮已完成的需求、现状、设计和命令审计。
- 预期：只提交本任务目录；正文写作仍等待用户确认。
