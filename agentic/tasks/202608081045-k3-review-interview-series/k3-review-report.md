# K3 第二阶段：独立审稿报告

> task-id: `202608081045-k3-review-interview-series`
> 审稿人：Kimi Code K3（独立审稿；事实仲裁与回写归 Codex）
> 审稿对象：`研究笔记/大厂后端面试-源码级深度剖析/` 14 份冻结文档（D00、D01～D11、DA、DB）
> 对账基准：2026-08-08 正式仓库 `code-scalpel` 当前源码（只读，未运行任何测试/构建/服务）
> 前置文件：`k3-inventory.md`（第一阶段清单共识）

## 1. 执行摘要

### 1.1 总评

这是一套事实纪律罕见的面试材料。本次审稿对 30 余处可静态核验的关键声明做了正式源码对账——dequeue SQL、批次参数、超时值、状态机代码、middleware 顺序、索引 tag、测试文件计数、CI workflow 细节——定向抽查全部通过。但需要诚实记录：**初稿"未发现一处事实性虚构"的绝对结论已被 Codex 仲裁推翻**。Codex 在复核时独立发现 D05 §6.1 原句"完全无变更时省下最贵的 analyzer／图写后半段"与源码顺序不符（Skip 判定发生在 analyzer 之后，省不掉本轮 analyzer），这是我第一轮漏检的真实事实错误，现补记为 F-009；Codex 已完成文章回写，当前文章该句已修正，不再构成错误。尤其难得的是：文章自己申报的缺口（无 fencing token、traceparent 未 Extract、cancel 被 SetFailed 覆盖、Sentinel 客户端未闭环、readiness 误报 neo4j connected、optional-auth 无撤销校验、OpenAPI 21/242、size histogram 未接线）逐条在源码中复核为真。证据标签体系（项目事实/结构推理/演进设计/历史数据）执行得相当严格。

发现的问题集中在四处：**跨篇演进顺序口径不齐**（同一批改进项在不同篇章的先后排序不同）、**架构图中出现但无正文支撑的两条链路**（协同编辑、生成/渲染）、**少量数字与格式的口径瑕疵**（242 路由数无核验日期、sandbox 超时"默认"措辞、LaTeX 公式异类）、**一处漏检的事实错误**（D05 fingerprint 节省范围，F-009，Codex 已回写）。没有 High 级发现。

### 1.2 最强三点

1. **缺口即资产的诚实结构**：每篇都把"当前实现/结构推理/演进设计"分栏，且自报缺口经源码复核全部成立（如 D07 §11.1 的 cancel 覆盖问题精确对应 `backend/pkg/agent/round.go:254-255` 与 `session.go` 中无条件的 `SetFailed`）。面试官反问"这系统有什么问题"时，答案有可定位的源码证据。
2. **原理与故障模式的绑定**：SKIP LOCKED、MVCC、WAL、Lua 原子性、GMP、GOMEMLIMIT 等原理全部落在项目具体配置上（如 `LockTimeout = 10 * time.Minute`、`bulkMutationBatchSize = 10000`），不是八股堆砌。
3. **D08 的负载分型方法论**："没有统一 QPS"的六类负载拆解＋历史数据局限性自审（指出 cache-hit、dev 模式、测错页面），是整套材料中最能体现高级工程师判断力的部分。

### 1.3 最大五个风险（均经本次源码复核成立，且文章已自报）

1. 队列租约无 fencing token：`UpdateStatus`/`Heartbeat` 仅按 `job_id` 无条件更新（`backend/pkg/queue/postgres_queue.go:118、:180`），stale worker 可回魂写入。
2. PG→Neo4j 双写无原子性，且 Neo4j schema 只有普通索引、无 uniqueness constraint（`backend/pkg/graph/neo4j/migration.go:33-36`），MERGE 并发重复依赖项目锁兜底。
3. Agent 执行为 API 进程内 goroutine，无 lease/recovery；且 `SetFailed` 无状态条件，canceled 可被覆盖为 failed（`backend/pkg/agent/session.go:79-95`、`round.go:254-255`）。
4. HA 配置资产与运行闭环的距离：Sentinel 客户端未接入、readiness 误报、traceparent 入站未 Extract（`backend/pkg/api/middleware/tracing.go:24`）。
5. 容量结论未实测：容量工装存在但未跑出当前主链路基线，面试中任何 QPS 数字都不能报——文章对此已足够诚实，风险在于口述时守不住。

## 2. 逐篇审稿表（14/14）

| ID | 结论 | 最强部分 | 待核风险 | 是否需要修改 |
| --- | --- | --- | --- | --- |
| D00 | 合格。总目录、证据标签与边界表准确 | §8 当前实现与目标态边界表（八行全部复核成立） | §7 行图片链接逃逸系列目录（F-007） | 小修（F-007） |
| D01 | 合格。业务对象先行、亮点/难点对称 | §9-§10 三亮点三难点的对称结构；§5.1 API/Worker 资源模型对比表 | §5 容器图含协同/渲染/反编译链路但无正文支撑（F-002）；§11 演进小节缺触发信号（F-003） | 小修（F-002、F-003） |
| D02 | 合格。middleware 顺序、Cookie/CSRF、JWT 双轨均与源码一致 | §4 洋葱顺序与 `router.go:108-116` 逐行对应；§9 自报 traceparent 缺口经 `tracing.go:24` 复核成立 | §5 "242 条路由"无核验日期且静态检索不可复现（F-005） | 小修（F-005） |
| D03 | 合格。索引审计是全文最硬的事实段落 | §5 `idx_jobs_type_status_priority` 名实不符，与 `internal/models/job.go:88-89` 完全一致；§3.1 双索引声明与 `migrations/v1.1_fingerprints.sql:43、71` 一致 | §16 "1097 live rows" 为运行快照，文章已正确标注日期与局限；无新问题 | 无需修改 |
| D04 | 合格。租约/重试/退避全部复核成立 | §8.1 fencing 缺口与 `postgres_queue.go` 无条件更新精确对应；§9 退避参数与 `retryBaseDelay/retryMaxDelay` 及 `sum%1000` jitter 一致 | §14 优化顺序与 §15 Q5 内部口径不齐，并与 D11 §9 排序冲突（F-001） | 小修（F-001） |
| D05 | 合格，但初稿漏检一处事实错误。IR 契约、批次、MERGE 语义准确 | §8 批次表与 `writer.go:22-31` 一致；§9 "无 uniqueness constraint" 与 `migration.go:33-36` 复核成立 | §6.1 原句"省下 analyzer／图写后半段"与源码顺序不符——Skip 判定在 analyzer 之后，省不掉本轮 analyzer（F-009，Codex 仲裁发现并已回写，当前文章已修正）；§13 演进小节缺触发信号（F-003） | 小修（F-003；F-009 已由 Codex 回写） |
| D06 | 合格。鉴权先行、60s TTL、Lua 限流、150ms 回退均核实 | §4-§5 cache-aside 主链与 `space/service.go:224-241、263` 一致；§8.1 的 0.2rps/burst3 与 `router.go:170-172` 一致 | §13 Sentinel 未闭环与 compose/客户端复核成立；无新问题 | 无需修改 |
| D07 | 合格。cancel 覆盖、背压参数复核成立，是全部篇章中缺陷描述最精确的一篇 | §11.1 与 `round.go:254-255`、`session.go:79-95` 逐行对应；§10 channel 32/终态 256 与 `broadcaster.go:52、80` 一致 | §15 演进小节缺触发信号（F-003） | 小修（F-003） |
| D08 | 合格。方法论最强，但体量最大、横向重述最多 | §1 六类负载表＋§10.3 历史数据局限性自审；compose 资源值逐项复核成立 | §2.2 "默认超时 15 分钟"措辞与代码默认 5m 冲突（F-004）；LaTeX 公式为全系列异类（F-006）；横向重述处缺"详见"链接（F-008） | 小修（F-004、F-006、F-008） |
| D09 | 合格。启动决策表逐行复核成立，是本轮核验最惊喜的一篇 | §3.1 硬/软依赖表与 `main.go:102-171` 完全一致；§10.1 optional-auth 缺口与 `auth.go:131-153` 复核成立；§2.1 "k8s 只有 .gitkeep" 属实 | 无新增问题 | 无需修改 |
| D10 | 合格。测试计数、大文件行数、CI 细节全部复核成立 | §5.1 计数（385/223/15/9）、§9 大文件表（997/3096/2181/1961/1621/1432/1338/1278/1720/1014/962）逐一吻合；§7.2 安全 workflow 边界与 `security.yml` 一致 | §3.2 "约 242" 同样无日期（并入 F-005） | 小修（F-005 关联） |
| D11 | 合格。转述数字抽查全部与正文/源码一致 | §10 危险话术对照表直接可用；§4 六个 STAR 故事的 R 栏全部是有源码证据的真缺口 | §9 重设计排序与 D04 §14 顺序不齐（并入 F-001） | 小修（F-001 关联） |
| DA | 合格。证据账本抽查无锚点失配 | §11 事实—推理—演进总账 12 条全部与本次复核结论一致 | §4 "1097 live rows" 快照已正确加限制语；无新问题 | 无需修改 |
| DB | 合格。术语映射准确，无夸大 | §3 fencing/lease/visibility timeout 区分清楚；§10 十组易混概念实用 | 无新增问题 | 无需修改 |

说明："是否需要修改"仅针对本报告登记的 finding；"无需修改"表示本轮未发现实质缺陷，不是担保永远正确。

## 3. 四条核心链路完整性审查

### 3.1 浏览器 → BFF → Gin → handler/service → PG/Redis

**完整性：可完整复述，无跳步。** D02 §7 给出浏览器→BFF→API→`user_sessions` 的完整时序（含 CSRF 分支），§4 给出 middleware 链，D06 §4 接续 handler→service→Redis/PG 的 cache-aside 路径。源码对账：middleware 顺序与 `backend/pkg/api/router.go:108-116` 一致；BFF cookie→Bearer＋CSRF 校验与 `frontend/src/app/api/cs/[...path]/route.ts:47-58` 一致；Space 鉴权先行与 `backend/pkg/api/space/service.go:224-227` 一致。唯一注意点：链路的"handler/service"层（Space 之外的业务 handler 长什么样）只有 D10 §1.3 的分层图兜底，没有一篇拿一个具体业务 handler 走完整条 handler→service→repository→SQL 路径——属"文章已有但可强化"，不构成缺陷。

### 3.2 上传/建任务 → claim → worker → analyzer → IR invariant → Neo4j → 发布/查询

**完整性：主链可复述；fingerprint 交接处原有一处跳步和一处事实错误，均已由 Codex 回写。** D01 §4 给端到端时序，D04 §4 给 claim 原子性，D05 §2/§5/§8 给 analyzer→invariant→三阶段图写。跳步在 **fingerprint 决策与图写触发之间**：D05 §6 讲了 Skip/Full 决策，D04 §11 讲了核心成功后的派生动作，但"fingerprint 在 worker 哪个阶段计算、Skip 时 Job/Run 如何终态化"在原稿只在 D05 §2 图里以 `FP -->|skip| DONE` 一笔带过，正文没有一句话讲 Skip 路径的状态写入——Codex 仲裁已接受该跳步（A-001）并补写终态闭环（Skip 分支更新 `last_seen_at`、Run 标 completed、CAS 推进 latest successful run，见 `backend/pkg/worker/incremental_executor.go:124-169`）。更严重的是同一段还藏着我漏检的事实错误：原稿称"完全无变更时省下最贵的 analyzer／图写后半段"，但源码顺序是 source download → analyzer → IR validation → `computeFingerprintsForRun` → Skip/Full 决策（`incremental_executor.go:89-120`），Skip 发生在 analyzer 之后，省不掉本轮 analyzer——已列 F-009，Codex 已修正该句。

### 3.3 Agent run → provider/tool round → event channel → SSE → cancel/终态

**完整性：四条链路中最好的一条。** D07 §2 生命周期分离、§3 统一 loop、§6 工具并发、§10 背压、§11 取消边界，环环相扣且全部有源码对账（`engine.go`、`round.go`、`broadcaster.go`、`session.go`、`conversation_store.go` 的 leaf CAS）。进程崩溃恢复缺口被文章自己点明（request-detached 而非 process-durable），与源码一致（未见 session lease/recovery 代码）。

### 3.4 写库 → 缓存失效/读回填 → 并发竞态与恢复

**完整性：可完整复述。** D06 §5 写后 DEL 主链＋§5.1 回填竞态时序图＋§5.2 DEL 失败的 TTL 收敛，构成完整闭环；§6 immutable revision 的版本化 key 给出"更优雅"对照。源码对账：`space/service.go` 读路径、`SetEX(..., 60*time.Second)`（service.go:263）一致。失效调用点本身未在本次逐行展开（写路径 DEL 的具体位置），但文章声明的行为与 service 层结构一致，风险低。

## 4. 底层原理—项目实现映射审查

| 原理 | 文章位置 | 项目连接质量 | 对账结果 |
| --- | --- | --- | --- |
| Gin/`net/http` | D02 §2、§5、§6 | `http.Server` 三个 timeout 值、radix tree 不夸大、`gin.Context` 不跨 goroutine | 与 `cmd/server/main.go:185-187` 一致 |
| MVCC | D03 §6 | 落到 claim 短事务、heartbeat 产生 dead tuple、autovacuum 监控项 | 成立（结构部分为推理，已正确标注） |
| WAL | D03 §7 | 明确"不保证跨库提交"，拒绝"有 WAL 不丢数据"的八股 | 成立 |
| 索引 | D03 §5、§5.1、§5.2 | 真实 `pg_indexes` 审计＋名实不符发现＋候选 partial index 的 predicate 限制 | 与 `internal/models/job.go:88-89` 一致 |
| SKIP LOCKED | D03 §6.1、D04 §4 | "保证什么/不保证什么"分栏；8 并发消费者×20 Job 集成测试 | 与 `postgres_queue_integration_test.go:34-35` 一致 |
| lease/幂等 | D04 §5、§8 | lease≠行锁；fencing 缺口有精确代码位置 | 与 `postgres_queue.go:27-31、118-156、180` 一致 |
| Redis 快/Lua | D06 §2、§8 | Lua read-modify-write 原子性落到 token bucket 脚本；时钟来自客户端 ARGV 的 skew 边界 | 与 `pkg/ratelimit/redis.go:25、72、84` 一致 |
| 缓存一致性 | D06 §5、§6 | 写后 DEL 竞态、TTL 收敛、immutable key 三档方案对比 | 与 `space/service.go` 一致 |
| GMP/GC | D08 §4、§6 | `GOMAXPROCS=2` vs 容器 1.5 核、`GOMEMLIMIT` 软限制与外部子进程同 cgroup 竞争 | 与 `deployments/docker-compose.yml:326-342` 一致 |
| channel/背压 | D07 §10、D08 §4.4 | 有界 channel 32、丢旧保终态、`AgentEventDropsTotal` | 与 `broadcaster.go:52、80、140` 一致 |
| context/取消 | D02 §6.1、D07 §11 | `context.Background()` 的 request-detached 边界；取消非即时 | 与 `engine.go` 及 `round.go` 一致 |
| SSE | D02 §10、D07 §10 | 三项响应头、连接容量模型、慢消费者策略 | 与 `route.ts:30-34` 一致 |
| Neo4j 事务/批次 | D05 §8、§10、§12 | 批次值、transaction memory、page cache≠heap | 与 `writer.go:22-31` 一致 |

结论：12 组原理全部落到项目实现或配置，未发现"原理正确但与项目无关"的脱节段落。D08 §6.1 引用 Go 官方 GC 指南的表述与官方文档口径一致（本次未联网复核，仅依据文章与本地知识比对，置信度 Medium）。

## 5. 10×/100× 容量演进审查

### 5.1 逐篇评估

| 篇章 | 演进小节 | 瓶颈 | 触发指标 | 顺序 | 代价 | 回滚/验证 |
| --- | --- | --- | --- | --- | --- | --- |
| D01 §11 | 10×/100× 总览 | 有（任务热表、连接预算、Neo4j） | 弱（定性） | 有（10× 六步；100× 四阶段图） | 部分 | 弱 |
| D03 §14 | PG 专项 | 有 | 中（"当前～10×" 分档但无阈值） | 有（四阶段表） | 有（"不急着做的事"栏） | 弱 |
| D04 §13、§14 | 换 MQ 判据＋优化顺序 | 有 | 中（§13 列了证据形式） | 有（§14 八步） | 部分 | 弱 |
| D05 §13 | 图/分析专项 | 有 | 弱 | 有 | 部分 | 弱 |
| D06 §13、§15 | Redis HA/连接 | 有 | 中 | 有 | 有 | 部分（演练步骤） |
| D07 §15 | Agent 专项 | 有 | 弱 | 有 | 部分 | 弱 |
| D08 §11 | 容量规划主干 | 有（最强） | 中（§3.3 信号表＋§11.1 容量模型） | 有 | 有 | 中（实验变量固定清单） |
| D09 §5.2、§8.3 | 发布/灾备 | 有 | 中（灰度指标清单） | 有 | 有 | 中（回滚、演练） |
| D11 §9 | 重设计排序 | 有 | —（设计题） | 有 | 部分 | — |

### 5.2 兼容性结论

各篇演进方向**不矛盾**（都是先观测/索引/fencing，再分区/outbox，最后 broker/分片/cell），但**排序口径不齐**，构成 F-001；触发信号普遍弱于 D08 自己的水准，构成 F-003。未发现把演进设计写成已实现能力的位置——D01 §11.2 的 outbox/broker、D08 §11.3 的 cell 架构均正确标注为演进。

## 6. 跨篇一致性对账

### 6.1 数字对账（抽查全部关键数字）

| 数字 | 出现位置 | 源码/配置 | 结果 |
| --- | --- | --- | --- |
| 242 条注册路由 | D02 §5、§13 Q1；D10 §3.2（约 242） | `backend/scripts/check-openapi-drift.sh:102-127`（运行时集合统计） | 跨篇一致；静态不可复现，未标日期（F-005） |
| OpenAPI 21 paths / floor 21 | D10 §3.2；DA §11 | `backend/api/openapi.yaml` 去重后 21 条 | 一致且核实 |
| 45% coverage floor | D10 §5.4；D11 §8；DA §9 | `backend/.github/coverage-floor` = 45 | 一致且核实 |
| 385/223/15/9 测试文件 | D10 §5.1；D11 §8；DA §9 | 实测 `find` 计数：385、223、15、9 | 一致且核实 |
| 节点 2000/边 5000/清理 1000/批量 10000 | D05 §8；D08 §2.1、§7.2；DA §5 | `writer.go:22-31` | 一致且核实 |
| 心跳 30s / 锁超时 10min / 最多 3 次 | D04 §8、§9；D11 §4 故事 A；D00 §9.1 | `worker.go:41`、`postgres_queue.go:27-31` | 一致且核实 |
| 退避 30/60/120s、cap 10min、jitter 0~999ms | D04 §9 | `postgres_queue.go:274-294`（`sum%1000`） | 一致且核实 |
| channel 32 / 终态保留 256 | D07 §10；D11 §4 故事 D；DA §7 | `broadcaster.go:52、80` | 一致且核实 |
| 限流 150ms 预算 | D06 §9；DA §6 | `ratelimit/redis.go:72` | 一致且核实 |
| LLM 0.2 rps / burst 3 | D06 §8.1 | `router.go:170-172` | 一致且核实 |
| Redis pool 50 | D06 §3、§15；DA §6 | `config.go:329` envDefault 50 | 一致且核实 |
| DB pool 100/10/1h | D03 §10；D08 §8.1 | `internal/database/postgres.go:80-82` | 一致且核实 |
| HTTP 30s/10min/120s、停机 30s、OTel 5s | D02 §3；D09 §5.1 | `main.go:185-187、222、74` | 一致且核实 |
| sandbox CPU 300s / 2GiB / compose 15m | D08 §2.2 | `compose.yml:360-362`、`config.go:363-369` | 值成立；"默认"措辞瑕疵（F-004） |
| 大文件行数表 | D10 §9 | 实测 `wc -l` 全部吻合 | 一致且核实 |
| jobs 约 1097 live rows（2026-08-08 快照） | D03 §5；DA §4 | 运行库快照，本阶段无权访问数据库 | 跨篇一致；需 Codex 以运行证据复核 |

### 6.2 术语与证据标签

- 四级证据标签在 D00 §4 定义、D08 篇首重述，全系列用法一致；"真实缺口"（D02 §9）、"项目事实/结构推理"内联标注语义统一。未发现标签混用。
- 术语口径一致：`SKIP LOCKED`、lease、fencing、cache-aside、at-least-once 在 D03/D04/D06/D11/DA/DB 之间无定义漂移。
- 能力边界表述一致：Sentinel 未闭环在 D00 §8、D06 §13、D09 §7.1、D11 §6.3、DA §11 五处口径相同；K8s 为空在 D09 §2.1、D10 §8.2、DA §11 三处口径相同。

### 6.3 对账结论

跨篇一致性整体优秀。仅两组瑕疵：演进排序口径（F-001）与个别数字标注（F-004、F-005）。

## 7. 缺失或不足的面试追问

以下为文章真正缺失（已检索全系列确认未覆盖），按被问概率排序：

1. **协同编辑链路**："Space 多人协同怎么做的？Yjs 的 update 怎么持久化、鉴权在哪里做、Hocuspocus 挂了会怎样？"——架构图与负载表均出现该链路，正文零覆盖。对应 F-002。
2. **JWT secret 轮换**："JWT secret 泄漏或定期轮换时，在线 session 怎么处理？"D02 §8 覆盖了撤销权威但未覆盖密钥轮换（结构推理：`backend/internal/config/config.go:436` 只校验强度，本次检索未见轮换/多密钥机制）。
3. **Neo4j 查询侧的项目当前配置**：D05 §12 列了七条治理手段，但全部是"应该做"，未给项目当前实际的 query timeout/memory/限流配置值或"当前未配置"的明确边界——被问"你们现在图查询超时是多少"时没有答案。建议文章补一行当前状态。
4. **sandbox seccomp 的具体内容**：D09 §10.5 提到 seccomp 配置存在，但未展开 profile 允许/拒绝了哪些 syscall；DA §2 锚到 `cmd/analyze-runner/`。被深挖"seccomp 怎么配的"时支撑薄。建议补一个锚点级说明。
5. **fingerprint 的具体计算内容**："fingerprint 哈希了什么？文件内容还是 IR？改一个注释会不会触发 Full？"D05 §6 讲了决策结果但末讲输入。源码锚点存在（`backend/pkg/worker/fingerprint.go`），建议正文补一句。

## 8. 结构、重复、链接、渲染与口述可用性

- **结构**：顺序链＋目录＋双附录的导航完整；D08 727 行为全系列最重，含 4 张 flowchart、1 张 stateDiagram、3 个 LaTeX 块，口述时建议只用 §1 负载表＋§11 容量模型两段，其余作备查（文章自身已在 §13 提供口述版）。
- **重复**：fencing、Sentinel、cancel 覆盖、242/21/45% 等在 3～5 篇重复出现。抽查各篇表述一致，属有意的多入口强化；风险是未来单点修改造成漂移，缓解方式见 F-008（重述处加"详见"链接，单一事实源）。
- **链接**：清单内互链全部有效（详见 `k3-inventory.md` 第 4 节）；文字型交叉引用未链接化（F-008）；两条图片链接逃逸系列目录（F-007）。
- **渲染**：D08 的 LaTeX 数学环境是全系列唯一非 mermaid/text 的公式表达（F-006）；D00 mindmap 已在 mermaid 11.16.1 验证范围内（依现状文档记录，本次未重跑渲染）。
- **口述难度**：D03 §5.1 候选索引 DDL、D05 §9 Cypher MERGE 示例属"看图可讲、背不下来"型，但均有配套原理句兜底，可接受。未发现必须逐字背诵才能讲清的段落。

## 9. 按收益排序的最小修订清单

0. F-009（Medium）：D05 fingerprint"省 analyzer"事实错误——**已由 Codex 回写修正，无遗留动作**；列于此仅为保持收益排序完整。
1. F-001（Medium）：统一演进顺序口径。
2. F-002（Medium）：给架构图中无正文支撑的链路补边界说明。
3. F-003（Medium）：为 D01/D05/D07 演进小节补触发信号。
4. F-005（Low）：给 242 路由数加核验日期与来源。
5. F-004（Low）：修正 D08 sandbox 超时的"默认"措辞。
6. F-008（Low）：文字型交叉引用链接化，D08 重述处加"详见"。
7. F-006（Low）：D08 LaTeX 公式改 text 代码块。
8. F-007（Low）：处理两条逃逸图片链接。

### F-001

- 严重度：Medium
- 类型：跨篇不一致
- 目标文章与章节：D04 §14（优化顺序把 fencing 列第 4 步）与 D04 §15 Q5（"优先级上应先补 fencing 和幂等"）、D11 §9（fencing＋索引并列第 1）、D08 §11.2（索引/fencing/公平捆绑为第 4 步）、D01 §11（完全未提 fencing）
- 当前内容或缺口：同一组队列改进项在不同篇章的先决顺序不一致；D04 内部"吞吐视角列表"与"正确性视角问答"并存但未说明视角差异
- 为什么会影响面试：开放题"你先改什么"是高频题（D11 §9 自列），不同篇章给出不同第一动作，口述时自相矛盾会被直接击穿
- 正式源码/配置/测试证据：`backend/pkg/queue/postgres_queue.go:118-156`（`UpdateStatus` 仅按 `job_id` 无条件更新）、`:180`（`Heartbeat`）；缺口本身真实存在，争议的只是演进排序表述
- 单一推荐修改：在 D04 §14 开头加一句视角声明（"本节按吞吐收益排序；正确性优先级见 Q5——fencing 与幂等先行"），并把 D11 §9 第 1 项与 D04 Q5 对齐为同一句话
- 置信度：High
- 是否需要 Codex 进一步运行证据：否

### F-002

- 严重度：Medium
- 类型：核心链路跳步
- 目标文章与章节：D01 §5（容器图含 `Yjs / Hocuspocus`、`D2 / Mermaid / PlantUML Renderer`、`Decompiler`）；D08 §1.1（协同编辑负载行）；D09 §2.1（拓扑含 `Hocuspocus :1234`）、§10.4（Hocuspocus secret 校验）；DB §1（WebSocket 行）
- 当前内容或缺口：协同编辑与生成/渲染两条链路在架构图、负载表、拓扑、安全配置、术语表中反复出现，但全系列没有任何一段讲其鉴权、消息流、持久化或故障语义，也没有源码锚点
- 为什么会影响面试：架构图是面试官的天然追问入口；图中组件答不出"它是干什么的、挂了会怎样"，会反向质疑候选人对自家架构的掌握
- 正式源码/配置/测试证据：`backend/deployments/docker-compose.yml`（hocuspocus 与 renderer 服务定义）、`backend/internal/config/config.go:441`（Hocuspocus secret 长度校验）、`frontend/src/app/(dashboard)/codesets/[id]/space/_hooks/use-space-collab.ts`（协同 hook）
- 单一推荐修改：在 D01 §5 后新增半页"图中未展开链路的边界"：一句话职责＋一条源码锚点＋"本系列聚焦后端主链，协同/渲染仅作架构存在性声明"的显式边界
- 置信度：High
- 是否需要 Codex 进一步运行证据：否

### F-003

- 严重度：Medium
- 类型：演进不可执行
- 目标文章与章节：D01 §11、D05 §13、D07 §15
- 当前内容或缺口：三篇的 10×/100× 小节是方向性 bullet 列表，缺"什么指标到什么状态时启动该步"的触发信号与"如何验证生效"的验证信号；D04 §13 与 D08 §3.3 已有更好范式但未对齐
- 为什么会影响面试："什么时候决定换 broker/拆服务"的标准追问下，方向性列表只能回答"做什么"，回答不了"什么时候做"，演进方案显得不可执行
- 正式源码/配置/测试证据：信号在项目中已可得——`backend/pkg/metrics/metrics.go:130`（WorkerPoolSize）、`:292`（GraphWriteWaitDuration）、`:316`（GraphWritePhase）、`backend/pkg/api/middleware/metrics.go:46`（HTTP duration Observe）
- 单一推荐修改：为三个小节各补一行"触发信号/验证信号"（如 D01 用 oldest pending age 与 DB pool wait，D05 用 graph write p95 与 transaction memory，D07 用 provider error rate 与 event drop 计数），与 D08 §3.3 信号表对齐
- 置信度：Medium
- 是否需要 Codex 进一步运行证据：否

### F-004

- 严重度：Low
- 类型：跨篇不一致
- 目标文章与章节：D08 §2.2
- 当前内容或缺口："分析子进程默认超时 15 分钟"——代码默认 `SANDBOX_TIMEOUT` envDefault 为 `5m`，15m 是 `docker-compose.yml` 的覆盖值；同段其余配置确为 compose 事实
- 为什么会影响面试：被问"代码里默认多少"时，按文章口径会答错；且 5m 与 15m 差 3 倍，不是口误级差异
- 正式源码/配置/测试证据：`backend/internal/config/config.go:369`（`envDefault:"5m"`）、`backend/deployments/docker-compose.yml:360`（`SANDBOX_TIMEOUT=15m`）
- 单一推荐修改：改为"分析子进程超时在 compose 中配置为 15 分钟（代码默认 5 分钟）"
- 置信度：High
- 是否需要 Codex 进一步运行证据：否

### F-005

- 严重度：Low
- 类型：证据不足
- 目标文章与章节：D02 §5 与 §13 Q1（"242 条路由"）；D10 §3.2（"约 242 个 registered routes"）
- 当前内容或缺口：242 来自 gate 脚本的运行时输出（Python 集合归一化去重），本次静态检索无法复现该数（直接数 `.GET(` 等注册点得到含 group 重叠的更大原始值）；文章未给该数字标注核验日期，与 D03 索引审计（带 2026-08-08）的标注纪律不一致
- 为什么会影响面试：路由数是可被一句"你怎么数的"追问的具体数字；无来源标注时回答只能含糊
- 正式源码/配置/测试证据：`backend/scripts/check-openapi-drift.sh:102-127`（`registered_routes()` 集合统计与打印）
- 单一推荐修改：在 D02 §5 改为"截至 2026-08-08，gate 输出识别 242 条注册路由"，D10 §3.2 保持"约"并同步日期
- 置信度：Medium
- 是否需要 Codex 进一步运行证据：是（重跑 gate 确认当前计数）

### F-006

- 严重度：Low
- 类型：导航渲染
- 目标文章与章节：D08 §1.2、§6.1、§11.1（三处 `\[ ... \]` LaTeX 数学环境）
- 当前内容或缺口：全系列其余公式均为 mermaid 或 text 代码块（DB §11 用 text），仅 D08 用 LaTeX；不支持 MathJax 的渲染环境会原样显示反斜杠源码
- 为什么会影响面试：材料若在不支持 LaTeX 的阅读器复习，容量模型公式不可读，恰好是 D08 最需要口述的部分
- 正式源码/配置/测试证据：渲染层问题，无后端源码证据；对照基准为 DB §11 的 text 公式块写法
- 单一推荐修改：三处公式改为与 DB §11 一致的 text 代码块（`L = λW` 纯文本形式）
- 置信度：Medium
- 是否需要 Codex 进一步运行证据：否

### F-007

- 严重度：Low
- 类型：导航渲染
- 目标文章与章节：D00 第 7 行、D01 第 23 行
- 当前内容或缺口：两张截图以 `../../code-scalpel/docs/assets/screenshots/readme-zh-CN/` 相对路径引用正式产品仓库 assets，逃逸出系列目录；系列目录单独分发或移动时图片即死链
- 为什么会影响面试：不影响口述，但影响材料的可移植性与离线复习
- 正式源码/配置/测试证据：本阶段受读边界限制未核验 assets 目标文件是否存在（链接位置本身确定）
- 单一推荐修改：由 Codex 核验目标存在后，在图片旁注明"图片来自正式仓库 docs/assets，路径相对 monorepo 根"，或将截图复制入系列目录
- 置信度：High
- 是否需要 Codex 进一步运行证据：是（核验 assets 文件存在性）

### F-008

- 严重度：Low
- 类型：导航渲染
- 目标文章与章节：D03 §15 Q5（"详见 Redis 篇"）、D04 §12（锁表引用图写 semaphore 与 singleflight）、D09 §5.1（"详见第 07 篇"）；另 D08 §7.3、§8.1、§8.2 横向重述 D02/D03/D06 结论处未带"详见"链接（仅 §8.1 末尾链接了 D03）
- 当前内容或缺口：文字型交叉引用未做成相对链接，全系列仅 D08→D03 一处正文级交叉超链接
- 为什么会影响面试：不影响内容正确性；影响复习时的跳转效率，且重述无单一事实源时长期维护易漂移
- 正式源码/配置/测试证据：纯文档结构问题，无后端源码证据；链接清单见 `k3-inventory.md` 第 4 节
- 单一推荐修改：把上述"详见第 X 篇"统一改为显式相对链接；D08 三处重述段末补"详见 D0X"
- 置信度：High
- 是否需要 Codex 进一步运行证据：否

### F-009

- 严重度：Medium
- 类型：事实错误 / 核心链路跳步
- 目标文章与章节：D05 §6.1（"为什么先做 Full/Skip 仍有价值"）
- 当前内容或缺口：修订前原文写"完全无变更时省下最贵的 analyzer／图写后半段"。源码实际顺序是 source download → analyzer → IR validation → `computeFingerprintsForRun` → Skip/Full 决策：Skip 判定发生在 analyzer 跑完之后，因此不能节省本轮 analyzer，只能省 graph write、fingerprint 重写和后续派生成本。这是我第一轮审稿漏检的事实错误，由 Codex 在仲裁中独立发现（04-codex-arbitration.md A-004）
- 为什么会影响面试："增量分析为什么快、快在哪"是 D05 的核心追问入口；按原句回答"省掉了分析器运行"会在源码追问下当场答错，且错误恰好在全文最值钱的 fingerprint 机制上
- 正式源码/配置/测试证据：`backend/pkg/worker/incremental_executor.go:89-120`（`downloadSourceForRun` → `runAnalyzerForRun` → `validateAnalysisResult` → `computeFingerprintsForRun` → `decideUpdateForRun` 的顺序）、`backend/pkg/worker/fingerprint.go:43-55`（`decideUpdate` 仅比较文件 ContentHash）
- 单一推荐修改：把该句改为"完全无变更时省下图写入、fingerprint 重写和后续派生成本；本轮 analyzer 已在 Skip 判定前运行，不在节省范围内"——**Codex 已完成文章回写，当前文章该句已修正，此项无遗留动作**
- 置信度：High
- 是否需要 Codex 进一步运行证据：否（已由 Codex 仲裁并回写）

## 10. 自检与剩余不确定性

### 10.1 自检

- 逐篇表恰好覆盖 D00、D01～D11、DA、DB，共 14 行。
- Finding 共 9 项，ID F-001～F-009 唯一且连续；严重度分布：High 0、Medium 4、Low 5。
- F-001～F-005 与 F-009 均含至少一个 `backend/` 或 `frontend/` 精确路径；F-006～F-008 为 Low 级文档结构问题，已按规则给出文章位置与对照基准。
- F-009 为 Codex 仲裁发现的漏检事实错误，已登记完整字段并标注"已由 Codex 回写"；当前修正后的文章不再被判为错误，F-001～F-008 原文与 ID 保留未动。
- 本文不含占位符与未定项；"文章已有但可强化"（§3.1 handler 分层）与"文章真正缺失"（§7 五条追问）已分列。
- 未修改任何文章、源码、测试或配置；未派生 subagent；未访问网络。

### 10.2 本轮核验通过的关键声明（正面记录）

dequeue SQL 与 claim 事务（`postgres_queue.go:59-96`）；fencing 缺失（同文件 118-156、180）；退避与确定性 jitter（同文件 274-294）；心跳 30s/锁 10min（`worker.go:41`、`postgres_queue.go:29`）；8×20 并发测试（`postgres_queue_integration_test.go:34-35`）；Agent cancel 覆盖（`round.go:254-255`、`session.go:79-95、111-119`）；channel 32/终态 256（`broadcaster.go:52、80`）；tracing 未 Extract（`tracing.go:24`）；/ready 误报 neo4j connected（`router.go:655-670`）；optional-auth 无撤销校验（`auth.go:131-153`）；索引名实不符（`internal/models/job.go:88-89`）；analysis_runs 双索引（`migrations/v1.1_fingerprints.sql:43、71`）；Neo4j 无 uniqueness constraint（`migration.go:33-36`）；图写批次（`writer.go:22-31`）；fingerprint 仅 Skip/Full（`fingerprint.go:39-55`）；conversation leaf CAS（`conversation_store.go:369-376`）；Space 鉴权先行与 60s TTL（`space/service.go:224-227、263`）；Lua 限流客户端时钟与 150ms（`ratelimit/redis.go:25、72`）；LLM 0.2/3（`router.go:170-172`）；DB pool 100/10/1h（`postgres.go:80-82`）；HTTP timeout 与停机 30s（`main.go:185-187、222`）；启动依赖决策表（`main.go:102-171`）；CSP nonce 策略（`frontend/src/middleware.ts:25-46`）；SSE 三响应头（`route.ts:30-34`）；Cookie 属性（`session.ts:24-31`）；compose 资源值（`docker-compose.yml:326-342、360-362`）；k8s 仅 .gitkeep；OpenAPI 21 paths；coverage floor 45；测试文件计数 385/223/15/9；大文件行数表；CI frontend job 不调 gate（`ci.yml`）；安全 workflow 边界（`security.yml:43、59、65、91`）。

### 10.3 剩余不确定性

1. **242 路由数**：机制存在但需重跑 gate 确认当前值（F-005，需 Codex 运行证据）。
2. **jobs 表 1097 live rows 等运行快照**：本阶段无权访问数据库，只能确认文章已正确标注快照日期与局限；需 Codex 以只读查询复核。
3. **写路径 DEL 失效调用点**：D06 §5 声明的"写 transaction commit 后 DEL"行为，本次核验了读路径与 TTL，未逐行展开全部写 handler 的失效调用（结构推理：与 service 层结构一致，风险低）。
4. **Listener 60s wait 与 2s 重连之外的细节**（如 broadcast channel close-and-replace 的精确语义）：已核验 `listener.go:58、83、150、173` 存在对应机制，未逐行推演全部并发边界。
5. **官方文档引用内容**（Go GC Guide、Redis pipelining 等外链表述）：本次未联网复核，仅比对文章表述与本地知识，置信度 Medium。
6. **242 以外的派生统计**（如 D10 §1.2 "782 个 Go 非测试源码文件"）：未逐一复算，抽查的主计数全部吻合，推定同源可信，但不排除个别派生数字漂移。
