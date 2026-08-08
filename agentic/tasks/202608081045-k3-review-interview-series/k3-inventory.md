# K3 第一阶段：14 份文档清单共识

> task-id: `202608081045-k3-review-interview-series`
> 审稿人：Kimi Code K3（独立审稿，不含正式缺陷结论）
> 审稿对象：`研究笔记/大厂后端面试-源码级深度剖析/` 直属 14 份 Markdown
> 核验基线：2026-08-08

## 0. 清单核对结论

- 目录直属 Markdown 恰好 14 份，与 `02-current-state.md` 声明的“总目录、11 篇正文、两份附录”一致。
- 实测合计 5,557 行、271,175 bytes，与现状文档记录一致，无差异。
- ID 分配遵循 `03-design.md` 阶段一冻结方案：`D00`=README，`D01`～`D11`=编号正文，`DA`/`DB`=两份附录；不重不漏。
- 本文件只做清单、覆盖矩阵与链接盘点，不下正式审稿结论。

## 1. 文件清单（14/14）

| ID | 文件 | 一级标题 |
| --- | --- | --- |
| D00 | `README.md` | Code Scalpel 大厂后端面试源码级深度剖析 |
| D01 | `01-业务全景与总体架构.md` | 01｜业务全景与总体架构：从代码资产到工程知识系统 |
| D02 | `02-HTTP请求链路-Gin-BFF与认证安全.md` | 02｜HTTP 请求链路：Gin、BFF 与认证安全 |
| D03 | `03-PostgreSQL数据模型-事务与索引.md` | 03｜PostgreSQL：数据模型、事务、MVCC、WAL 与索引 |
| D04 | `04-异步任务系统与并发一致性.md` | 04｜异步任务系统：PostgreSQL Queue、并发控制与一致性 |
| D05 | `05-多语言分析-IR与Neo4j知识图谱.md` | 05｜多语言分析、统一 IR 与 Neo4j 知识图谱 |
| D06 | `06-Redis缓存限流与热点治理.md` | 06｜Redis：缓存、限流、一致性与热点治理 |
| D07 | `07-Agent-Harness与LLM流式系统.md` | 07｜Agent Harness：LLM 流式任务、工具调用与上下文工程 |
| D08 | `08-高并发高性能与容量演进.md` | 08｜高并发、高性能与容量演进：不要先说“加 Redis” |
| D09 | `09-高可用可观测部署与安全.md` | 09｜高可用、可观测、部署与安全：系统失败时还能不能说清楚 |
| D10 | `10-工程实践-测试体系与CI-CD.md` | 10｜工程实践、测试体系与 CI/CD：怎样证明改动没有把系统弄坏 |
| D11 | `11-面试作战手册.md` | 11｜面试作战手册：把一个“大而全”项目讲成可信的工程故事 |
| DA | `附录A-源码地图与证据账本.md` | 附录 A｜源码地图与证据账本 |
| DB | `附录B-术语与原理速查.md` | 附录 B｜术语与原理速查 |

## 2. 逐篇使命、主题与图表

| ID | 核心使命 | 主要技术主题 | 主要图表类型 |
| --- | --- | --- | --- |
| D00 | 系列总目录：一句话项目陈述、证据标签体系、阅读路线与全系列索引 | Codeset 业务边界；全系统主链；四级证据标签（项目事实/结构推理/演进设计/历史数据）；当前实现与目标态边界表 | mermaid flowchart（主链、证据优先级）、mindmap（面试切入点）、索引表 |
| D01 | 讲清业务对象、容器级架构、模块边界与存储分工，给出亮点与难点 | Codeset/Job/AnalysisRun/IR/Graph/Asset/Agent Session 业务对象；API 与 Worker 分进程；模块化单体 composition root；四类存储选型；PG 队列、统一 IR、Agent 持久任务三大亮点；PG↔Neo4j 双写、分批图写中间态、核心/派生完成三大难点；10×/100× 演进 | mermaid sequenceDiagram（业务主链）、flowchart TB（容器架构）、flowchart LR（100× 四阶段）、text 装配树、多张选型/对比表 |
| D02 | 从 `net/http` 到 Gin 到 BFF 的完整请求链路与浏览器安全边界 | `http.Server` timeout；middleware 洋葱顺序与 ErrorEnvelope/Recovery 位置；404/405 处理；radix tree 路由；`gin.Context` 生命周期；BFF cookie→Bearer；HttpOnly/SameSite/Secure；CSRF double-submit；JWT 与 opaque session 双轨撤销；Request ID/日志/metric/trace 串联；SSE 代理缓冲与连接容量；CORS 非认证 | mermaid flowchart（调用层次、可观测串联）、sequenceDiagram（middleware 出站入站、BFF 请求链）、Go/JSON/text 代码块、配置与 Cookie 属性表 |
| D03 | 以 jobs 表为案例讲透 PG 数据模型、不变量、索引、MVCC、WAL 与事务边界 | ER 主链与四个核心不变量（job→run 唯一、token hash、CAS latest pointer、状态/锁字段相容）；GORM 与原生 SQL 分工；`pg_indexes` 实测索引审计（`idx_jobs_type_status_priority` 名实不符）；dequeue 候选 partial index；MVCC 与 Read Committed；dead tuple/autovacuum；WAL 能力边界；JSONB/pgvector/ltree；连接池预算乘法；SQL 日志参数化；迁移纪律；EXPLAIN 定位方法 | mermaid erDiagram、sequenceDiagram（SKIP LOCKED 竞争）、stateDiagram-v2（outbox 状态机）、flowchart（WAL 提交流、SQL 定位流程）、SQL 代码块、索引/演进阶段表 |
| D04 | 论证至少一次语义下的队列正确性：claim 原子性、lease、重试、公平性与换 MQ 判据 | Job 状态机；`FOR UPDATE SKIP LOCKED` claim 事务；claim 去重≠业务 exactly-once；崩溃重放的幂等要求；LISTEN/NOTIFY＋30s 轮询兜底与 thundering herd；worker pool 扩缩模型；heartbeat 30s/lock 10min lease；缺 fencing token 的 stale writer 场景；指数退避＋确定性 jitter；error_class 与重试分类；queue_lane 未入 dequeue 的公平性缺口；核心成功与派生成功分离；五层锁对比；outbox 迁移路径 | mermaid stateDiagram-v2（Job 状态机）、sequenceDiagram（并发 claim、崩溃重放、outbox relay）、flowchart（通知/轮询、派生 outbox）、SQL 代码块、字段/策略/锁对比表 |
| D05 | 证明“统一 IR 先于图数据库”：多语言分析器对齐、fidelity 分级、契约校验与图写一致性 | Analyzer Registry 与 graded fallback；fidelity tier（structural/semantic/compiled/unknown）与 CapabilityManifest；protobuf IR 结构与词汇表；IR invariants fail-closed（先于 ClearProject）；fingerprint 的 Skip/Full 边界与 partial 难点；项目级 advisory lock（pin connection）；Neo4j 三阶段分批写与批次参数；scoped MERGE key 与 `:Deleted`/`valid_to` 时间语义；缺 uniqueness constraint 的审计发现；分批中间态与版本发布模型；PG↔Neo4j 双写故障矩阵；图查询治理 | mermaid flowchart（分析 pipeline、invariant 判定、版本发布）、sequenceDiagram（三阶段批写）、Cypher 代码块、fidelity/批次/故障矩阵表 |
| D06 | 把 Redis 定位成可降级性能层：cache-aside 主链、Lua 限流与 HA 未闭环的诚实边界 | Redis 职责边界（非业务真相）；`pkg/cache.Client` 工程封装（noop/singleflight/jitter）；Space tree cache-aside 与鉴权先行；singleflight 边界；写后 DEL 与经典回填竞态；immutable revision 版本化 key；TTL jitter；Lua token bucket 实现与时钟/skew 边界；150ms 超时后本地 fallback 与多副本放大；fail-open 分级策略；热点读/写、大 Key 治理；穿透/击穿/雪崩/污染；Sentinel overlay 存在但客户端直连 master；maxmemory=allkeys-lru 对限流的隐含影响 | mermaid sequenceDiagram（cache-aside 主链、写后失效、回填竞态）、flowchart（token bucket 判定）、方案对比/故障策略表 |
| D07 | 把 Agent 讲成持久异步任务系统：round loop、工具并发、上下文工程、SSE 背压与取消语义 | AgentSession 状态机；请求与执行生命周期分离（`context.Background()` 只做到 request-detached，未做到 process-durable）；统一 streaming/batch `runNativeLoop`；PromptEnvelope 动态构造；server-side 工具 allowlist 与 deferred tools/tool_search；tool-use 配对不变量与并发分批；context window 分层压缩与 circuit breaker；conversation tree＋leaf CAS；memory 召回与污染风险；SSE channel 32 背压、终态保留 256；取消语义与 canceled 被 SetFailed 覆盖问题；provider 错误/重试/熔断矩阵；token 成本治理；prompt injection 防线；10×/100× 演进 | mermaid sequenceDiagram（生命周期、工具并发）、flowchart（round loop、工具范围、context 压缩决策）、gitGraph（conversation 分支示意）、SQL CAS 代码块、熔断机制表 |
| D08 | 拒绝“一个 QPS”叙事：按六类负载分别建模容量、性能定位方法论与 10×/100× 路径 | 六类负载容量单位；Little’s Law；性能分区图；已实现能力清单与边界；入口保护/削峰/背压/隔舱；weighted admission control；限流位置分层；Redis 回退取舍；熔断状态机；GMP/netpoller；`GOMAXPROCS=2` 与容器 1.5 CPU 的关系；CPU/内存/GC 优化清单；`GOGC`/`GOMEMLIMIT` 与 GC thrashing；BFF 一跳成本、预签名直传；批处理 RTT 权衡；SSE 容量模型；PG/Redis/Neo4j 各自性能边界；RED/USE 与 pprof 工具矩阵；pprof 未在正式 server 开放的证据边界；四类性能测试与实验变量固定；2026-05-17 历史数据局限性；worker 容量一阶模型；100× cell 架构；不立刻换 Kafka 的判据 | mermaid flowchart（性能分区、准入决策、瓶颈定位、100× cell）、stateDiagram-v2（熔断）、LaTeX 公式块（Little’s Law、GC 成本、容量模型）、负载/信号/工具/历史数据表 |
| D09 | 划清“配置资产”与“运行闭环”：故障语义、探针、优雅停机、灾备、可观测与安全纵深 | SLI/SLO/SLA 与 RPO/RTO 语言；主栈拓扑与 k8s 目录为空的成熟度判断；启动依赖硬/软决策表；故障矩阵；`/health` 与 `/ready` 现状（nil Neo4j 仍写 connected 的缺口）；推荐探针分层；SIGTERM 停机时序与 30s/10min 截断矛盾；滚动发布与灰度指标；无状态扩容的进程内状态审计；Redis Sentinel/MinIO/PgBouncer overlay 不过度宣称；备份恢复地板（PG+MinIO+manifest，Neo4j 重建）与 3-2-1/加密/RTO 缺口；metrics/logs/traces 三支柱；query string 日志脱敏风险；OTel 入站 Extract 缺失；认证撤销、optional-auth 审计点、CSP nonce、CORS、`ValidateSecurity` 硬门、分析沙箱与供应链；三条排查 runbook | mermaid flowchart（部署拓扑、恢复模型、三支柱、p99 排查）、sequenceDiagram（停机时序、滚动发布）、JSON 探针示例、决策/故障/成熟度/缺口表 |
| D10 | 回答“怎样证明改动没把系统弄坏”：单仓库结构、契约治理、测试分层、CI 边界与 CD 缺口 | monorepo 顶层职责与 Go 包边界；显式 DI 与 composition root（`cmd/worker/main.go` 约 997 行）；OpenAPI ghost path gate＋coverage floor（21 paths vs 约 242 routes）；错误 envelope 契约；migration expand-contract；测试资产快照（385 Go/223 前端/15 Playwright/9 Studio ST）；六层测试金字塔；`gate.sh` 八步与 45% coverage ratchet；disposable test stack 与 `CS_TEST_STACK=1` fail-closed；旧 E2E skip 假绿风险；前端 gate 与 Studio ST 确定性判定；主 CI/安全 workflow 边界（npm audit 信息项、moving tag）；镜像发布矩阵缺口；大文件热点清单；日常开发闭环 | mermaid flowchart（分层、契约链、测试金字塔、CI 主链、推荐 CD、开发闭环）、text 目录树、资产快照/发布能力/热点文件表 |
| D11 | 面试执行层：把前十篇压缩成可口述的 30s/90s/5min 版本、STAR 故事与追问树 | 三种长度项目介绍；BAT 水准自评与危险信号；六个 STAR 故事（PG 队列、统一 IR、Redis 一致性、Agent/SSE、认证闭环、测试可信度）；追问树；Gin/PG/Redis/Go 快问快答；架构并发深挖；HA/安全/工程快问；开放设计题（重设计优先级、微服务代价、降本）；危险话术对照；简历模板；七天复习计划；面试当天检查表 | mermaid flowchart（5 分钟叙事结构、追问树）、STAR/话术对照/复习计划表 |
| DA | 证据账本：按技术点回到源码入口，并把每条结论标注证据等级 | 最短源码阅读路线；入口/基础设施、HTTP/BFF/认证、队列并发、分析器/IR/图谱、Redis、Agent、可观测部署、测试 CI 九大锚点表；2026-08-08 运行库只读证据（jobs 1,097 live tuples、索引名实不符）；批次默认值；运行路径证据（/health、/ready、/metrics）；性能证据账本（可证明/历史/不能证明三分）；事实—推理—演进总账（12 条命题定级）；面试证据表达句式 | mermaid flowchart（阅读路线）、九张锚点表、历史数据表、证据总账表 |
| DB | 面试前速查：每条术语只保留定义、项目映射与陷阱 | HTTP/Gin/BFF；PG 与事务；队列与分布式并发；Redis 与缓存；Neo4j 与图；Go 并发/内存/性能；HA 与可观测；安全；测试与交付；十组易混概念；公式速记；官方资料入口 | 纯表格（九张术语表＋易混概念表）＋text 公式块，无 mermaid |

## 3. 审稿维度覆盖矩阵

记号：●＝本篇主战场；◐＝实质章节或系统性转述；○＝索引级提及或单点引用；—＝基本不涉及。

| ID | 业务/架构 | HTTP/安全 | PostgreSQL | 队列并发 | IR/Neo4j | Redis | Agent/SSE | 高并发容量 | 高可用可观测 | 工程测试 | 面试表达 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D00 | ● | ○ | ○ | ○ | ○ | ○ | ○ | — | ○ | — | ● |
| D01 | ● | — | ○ | ○ | ○ | ○ | ○ | ○ | — | — | ● |
| D02 | ○ | ● | ○ | — | — | ○ | ◐ | ○ | ○ | — | ● |
| D03 | ○ | ○ | ● | ◐ | ○ | ○ | — | ◐ | — | ○ | ● |
| D04 | ○ | — | ◐ | ● | ○ | ○ | — | ◐ | ○ | ○ | ● |
| D05 | ○ | — | ◐ | ○ | ● | — | — | ◐ | ○ | — | ● |
| D06 | — | ○ | ◐ | — | — | ● | — | ◐ | ◐ | — | ● |
| D07 | ○ | ○ | ◐ | ◐ | ○ | ○ | ● | ◐ | ○ | — | ● |
| D08 | ○ | ○ | ◐ | ◐ | ◐ | ◐ | ◐ | ● | ○ | ◐ | ● |
| D09 | ○ | ◐ | ○ | ○ | ○ | ◐ | ○ | ○ | ● | ○ | ● |
| D10 | ◐ | ○ | ○ | ○ | ○ | — | ○ | ○ | ◐ | ● | ● |
| D11 | ◐ | ◐ | ◐ | ◐ | ◐ | ◐ | ◐ | ◐ | ◐ | ◐ | ● |
| DA | ○ | ◐ | ◐ | ◐ | ◐ | ◐ | ◐ | ◐ | ◐ | ◐ | ◐ |
| DB | — | ◐ | ◐ | ◐ | ◐ | ◐ | ○ | ◐ | ◐ | ◐ | ○ |

矩阵观察（仅为覆盖结构，不是质量结论）：

- 11 个维度均有 ● 级主战场篇章，无空白维度。
- “面试表达”维度在 14 篇中全部出现（每篇末尾的面试追问/总结/证据句式），D11 为执行层收口。
- D08 是横向最重的一篇（727 行，覆盖 7 个维度达 ◐ 以上），第二阶段需留意其与 D02/D03/D04/D06 的内容重叠度。
- DA/DB 为横向附录，不引入新主战场，其价值取决于与正文事实是否一致。

## 4. 本地链接盘点

### 4.1 链接拓扑（全部指向清单内文件）

| 源 | 显式链接目标 |
| --- | --- |
| D00 | D01～D11、DA、DB（阅读路线 A/B/C＋全系列索引表，13 个目标全覆盖） |
| D01 | D02（下一篇） |
| D02 | D01、D03（上一篇/下一篇） |
| D03 | D02、D04 |
| D04 | D03、D05 |
| D05 | D04、D06 |
| D06 | D05、D07 |
| D07 | D06、D08 |
| D08 | D00、D07、D09（导航行）；正文内另行链接 D03（第 8.1 节“详见”） |
| D09 | D00、D08、D10（导航行与篇尾各一次 D10） |
| D10 | D00、D09、D11（导航行与篇尾各一次 D11） |
| D11 | D00、D10、DA、DB（导航行与篇尾各一次 DA/DB） |
| DA | D00、D11、DB |
| DB | D00、D11、DA |

### 4.2 盘点结论

- 清单内互链全部可解析到 14 份文件之一，无拼写错误、无指向不存在 Markdown 的死链。
- 正文链呈单向顺序链 D01→…→D11；D00 与 D08～D11、DA、DB 有导航行回链；D01～D07 没有回 D00 的目录链接，仅有“上一篇/下一篇”。
- D08 正文有一条指向 D03 的节内“详见”链接，是顺序链之外唯一的正文级交叉超链接。
- 文字型交叉引用未做超链接，例如 D03 第 15 节“详见 Redis 篇”、D04 第 12 节对图写锁的引用、D09 第 5.1 节“详见第 07 篇”、D11 各故事对正文的引用；这些依赖读者自行定位。

### 4.3 不在 14 份清单内的链接

| 位置 | 链接 | 说明 |
| --- | --- | --- |
| D00 第 7 行 | `../../code-scalpel/docs/assets/screenshots/readme-zh-CN/landing.png` | 图片，相对路径逃逸出系列目录，指向正式产品仓库 assets |
| D01 第 23 行 | `../../code-scalpel/docs/assets/screenshots/readme-zh-CN/codesets.png` | 图片，相对路径逃逸出系列目录，指向正式产品仓库 assets |

两条图片链接不在本次审稿清单范围内；受本阶段读边界限制，未核验目标文件是否存在，仅登记为待 Codex 核验项。

## 5. 下一阶段重点审查区域（非最终结论）

1. **跨篇重复事实的一致性**：fencing token 缺失、dequeue 索引名实不符、Sentinel 客户端未闭环、traceparent 入站 Extract 缺失、Agent canceled 被 SetFailed 覆盖、OpenAPI 21/242、45% coverage floor、历史压测数字等命题在 3 篇以上重复出现，需逐处核对数字、措辞与证据标签是否完全一致，防止同一事实在不同篇章漂移。
2. **D08 与专章的边界重叠**：D08 横向重述了 PG 连接池、Redis 热点/大 Key、Neo4j 批次、SSE 容量、限流回退等内容，需判断是“有意的面试综合”还是会造成维护双写；重点核对与 D02/D03/D04/D06 的表述是否逐字一致。
3. **D11 转述对正文的忠实度**：作战手册的数字转述（channel 32、terminal 256、30s 心跳/10min 失锁、3 次重试、150ms 限流预算等）需要与 D02～D10 正文和源码锚点逐一对账，二手压缩最容易引入口径漂移。
4. **DA 证据总账与正文的互证**：DA 的 12 条命题定级、jobs live tuples 快照、批次默认值、运行路径证据是全文事实中枢，第二阶段应对照正式源码验证锚点符号仍存在且证据等级标注正确。
5. **证据标签体系统一性**：D00 定义四级标签，D08 自带一张四级标签表，其余篇章内联使用“项目事实/结构推理/真实缺口”等写法，需核验标签语义在全系列是否同一套、有无混用或自定义变体。
6. **渲染与格式异类**：D08 使用 LaTeX 数学环境（`\[ ... \]`）表达 Little’s Law 与容量模型，其余篇章一律 mermaid/text，需确认目标阅读环境支持该语法；DB 无任何 mermaid，D00 使用 mindmap，均需与已验证的 mermaid 11.16.1 渲染范围核对。
7. **图片外链与文字型交叉引用**：第 4.3 节两条逃逸图片链接的存在性、以及 4.2 节未超链接化的“详见第 X 篇”引用是否应升级为显式链接。
8. **核心链路跳步检查**：上传→入队→claim→分析→IR 校验→图写→发布→查询 这条主链分散在 D01/D03/D04/D05 四篇，第二阶段需以“读者能否仅凭文章复述”为标准检查篇际衔接是否隐含跳步（例如 fingerprint 决策与图写触发点在 D04 与 D05 之间的交接）。
9. **十倍/百倍演进的可考核性**：各篇演进章节是否普遍给出触发指标、实施顺序与代价，还是部分仍停留在方向性描述；重点看 D01 11 节、D05 13 节、D07 15 节与 D08 11 节之间的演进路线是否互相兼容、有无矛盾排序。
10. **源码锚点时效性**：各篇“源码锚点”表合计百余条路径/符号引用，本阶段未对照正式仓库核验，第二阶段需按 Codex 仲裁流程逐条回到源码确认。

## 6. 自检

- 文件集合恰好 14 份：D00、D01～D11、DA、DB，ID 不重不漏。
- 第 1、2、3 节表格行数均为 14，与文件数一致。
- 本文不含占位符与未定项；图片外链与源码锚点列为“待 Codex 核验”，不构成 K3 的事实断言。
- 本文仅完成清单、矩阵与链接盘点；未开始正式审稿，未创建 `k3-review-report.md`，未读取产品源码与任何越界目录。
