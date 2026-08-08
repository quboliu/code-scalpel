# 现状分析：事实底座与关键结论

> 本文只记录来自正式源码、配置、测试和运行产物的初步事实。Kimi 版本不在证据链内。

## 1. 系统定位

Code Scalpel 不是单一 CRUD 服务，而是一个多语言代码智能平台。核心业务闭环包括代码集管理、多语言静态分析、统一 IR、知识图谱、语义检索、图表与 Studio Agent。它把典型后端面试主题连接在同一条真实主线上：HTTP 与认证、异步队列、并发控制、事务、缓存、图数据库、对象存储、流式 Agent、可观测性和交付门禁。

## 2. 当前技术栈

| 层次 | 已确认实现 |
| --- | --- |
| API | Go 1.25、Gin 1.11、`net/http`、GORM |
| 关系与向量数据 | PostgreSQL 16、pgvector、ltree |
| 图数据 | Neo4j 5 |
| 缓存与限流 | Redis、go-redis、Lua token bucket、singleflight |
| 对象存储 | MinIO / S3 接口 |
| 分析执行 | 多语言 analyzer registry、语言运行时容器、protobuf IR |
| Agent | 流式／批式统一 round loop、工具调用、上下文压缩、记忆、SSE |
| 可观测性 | JSON slog、Prometheus、OpenTelemetry OTLP |
| 前端边界 | Next.js BFF、HttpOnly Session、double-submit CSRF、React Query、Zustand |
| 交付 | Docker Compose、GitHub Actions、质量门禁、隔离集成／E2E／Studio ST |

## 3. 已验证运行拓扑

本机部署产物包含 API、正式前端、edge、PostgreSQL、Neo4j、Redis、MinIO、分析 worker、生成 worker、多语言运行时、Hocuspocus、反编译器、D2／Mermaid／PlantUML renderer、Prometheus 与 Grafana。

真实端点验证：

- `GET :8080/health` 返回 `code-scalpel-api` healthy；
- `GET :8080/ready` 当前返回 PostgreSQL、Neo4j ready；
- `GET :8080/metrics` 暴露 `codescalpel_*` HTTP、worker、cache、graph、agent 等指标。

这些结果只能证明当前实例的对应观测面，不等价于全系统高可用或容量结论。

## 4. 核心源码事实

### 4.1 请求与认证链路

- API 使用 `gin.New()`，显式装配 Request ID、统一错误、Recovery、日志、Tracing、Metrics 与 CORS。
- `/api/v1` 统一受认证边界保护；后端同时识别 JWT 和不透明 session token。
- 正式前端 BFF 从 HttpOnly Cookie 读取 session，将其转换为 Bearer 转发；不安全方法执行 double-submit CSRF 检查。
- SSE 代理显式禁用缓存与缓冲，保留请求 ID 和流式响应语义。
- CORS 不启用 credential cookie 跨域传递。

### 4.2 PostgreSQL 与任务队列

- GORM 启用参数化日志，慢 SQL 阈值 200ms；连接池初始配置为 idle 10、open 100、lifetime 1h。
- 迁移体系同时包含编号迁移与受控 AutoMigrate，并使用 pgvector、ltree、JSONB 等 PostgreSQL 能力。
- `Job` 队列以事务配合 `FOR UPDATE SKIP LOCKED` 抢占；有 priority、available_at、锁超时、heartbeat、最多三次尝试与指数退避。
- `LISTEN/NOTIFY` 用作低延迟唤醒，30 秒轮询作为丢通知或断连时的正确性兜底。
- worker 池可在配置的上下界动态调整。
- `queue_lane` 已存在且完成回填，但当前 dequeue 排序尚未消费该字段；不能声称已经实现 lane fairness。

### 4.3 分析、IR 与图写入

- 多语言 analyzer 输出统一 protobuf `AnalysisResult`；IR 有节点／边类型词汇表与完整性约束检查。
- 分析任务固定单个 SQL 连接并获取项目级 PostgreSQL advisory lock，防止同项目并发写入。
- fingerprint 决策当前只有 Full 与 Skip，没有真正的 Partial 路径。
- Neo4j 节点、边和 mutation 分批写入；incremental 路径使用作用域键，并用 `:Deleted` 与 `valid_to` 保留时间语义。
- PostgreSQL 事务内会调用 Neo4j 外部写入。两者没有分布式原子事务：Neo4j 成功后 PostgreSQL 回滚可形成不一致，这是必须诚实说明的演进点。
- Neo4j 分批事务会出现中间态；应用级锁与重试收敛承担关键作用。

### 4.4 Redis

- 缓存客户端支持 noop 模式、连接池、TTL 抖动与 singleflight。
- Space 树采用 cache-aside：每次先鉴权，miss 后 singleflight＋二次检查，读数据库并写 60 秒缓存；写路径提交后删除缓存。
- 不可变 revision 内容按 revision ID 缓存 5 分钟，无需更新失效。
- 限流使用 Redis Lua token bucket 保证单 Key 原子更新；Redis 故障时退化为进程内桶并记录 fail-open 指标，而非无条件放行。
- HA overlay 虽包含 Sentinel，但应用当前仍以普通 `redis.NewClient` 连接 master 地址，未使用 Sentinel failover client；不能宣称 Redis 自动故障转移已经闭环。

### 4.5 Agent Harness

- 统一 round loop 支持流式和批式模型、工具选择、延迟工具加载、记忆召回、上下文准备／压缩、token 统计和多工具并发批次。
- 异步 session 脱离 HTTP request context 运行；取消先做 owner 校验并持久化，再由每轮检查收敛。
- 事件 broadcaster 的单 session channel 有界为 32；满时丢最旧事件并打指标，终态短暂保留供迟到订阅者读取，不是完整事件回放。
- 存在上下文压缩和 routine 连续失败维度的 circuit breaker，但没有覆盖所有外部依赖的通用熔断器。

### 4.6 可观测与工程门禁

- OTel 通过 OTLP gRPC batch exporter 输出，日志可注入 trace/span ID；Prometheus 指标面较完整。
- 自定义 Gin tracing 会创建 server span，但当前源码未见从入站 header 调用全局 propagator `Extract`，跨进程 traceparent 延续需作为审计点而非既成能力。
- liveness 始终反映进程存活；readiness 当前只覆盖 PostgreSQL 与 Neo4j。Redis、MinIO、LLM 不在门禁中。
- Neo4j client 为 nil 时 readiness 文案仍可能显示 connected，存在健康语义真实性缺口。
- 后端门禁覆盖版本漂移、OpenAPI 漂移、vet、固定版 lint、build、test 与覆盖率 floor；前端门禁覆盖 lint、typecheck、契约漂移、测试、build 与按改动触发的真实 Studio ST smoke。
- GitHub 前端 CI 并不始终执行 Studio ST；不能把本地／pre-push 门禁扩大描述成云端每次必跑。

## 5. 高可用与容量现状

- 当前主部署仍是 PostgreSQL、Redis、Neo4j、MinIO、API 等关键组件的单实例主路径。
- HA overlay 提供 Redis replica／Sentinel、MinIO 多节点、PgBouncer 等目标态组件，但 Redis Sentinel 与 PgBouncer 尚未真正接入应用主路径。
- 正式源码内没有可直接部署的 Kubernetes／Helm 清单；相关内容只能作为演进设计。
- 没有 Kafka、RabbitMQ、NATS 等外部业务消息队列；当前 PG 队列是有意识的复杂度取舍。
- 已有历史 k6、Playwright、Lighthouse 产物，但日期和测试形态不能代表当前冷路径容量；正文必须附带测试条件和证据等级。

## 6. 最值得面试深挖的矛盾

1. 单库简化的一致性优势，如何与 PG 队列扩展上限平衡；
2. `SKIP LOCKED` 的并发吞吐，如何面对饿死、公平性、热点语言和至少一次处理；
3. PostgreSQL 与 Neo4j 的双写边界，如何从“应用锁＋重试”演进到 outbox／reconciliation；
4. cache-aside 的短暂不一致与删除失败，如何结合版本 Key、CDC 或延迟双删做取舍；
5. 长 SSE／LLM 请求带来的连接、背压、取消、成本与故障隔离；
6. 多语言分析的 CPU／内存隔离与 worker 动态扩缩，如何从单机 Compose 演进到多节点调度；
7. “配置文件里出现 HA 组件”与“故障转移链路真正闭环”之间的证据差距。
