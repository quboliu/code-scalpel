# Agent 平台质量审计交付

## 任务目标

从正式单仓库源码、当前运行栈和质量门产物出发，评价 Code Scalpel 的 Agent 系统目前达到什么成熟度，并按 10 分制给出分项分数、综合分与提升到 9 分所需的硬条件。本任务为只读审计，不修改生产代码、配置或数据，也不触发真实 LLM Agent run。

## 总结论

**当前综合评分：7.4／10（合理区间 7.1–7.7）。**

这是一个**架构成熟、能力完整的强 Beta／受控生产平台**，不是 demo，也不只是聊天壳。它适合内部团队、可信用户和有人工兜底的真实工作流；暂时还不适合被定义为“长任务可跨重启续跑、多副本无状态扩缩、敏感写操作可完全托付、质量回归有硬证据”的企业级自治 Agent 平台。

最准确的描述是：**设计成熟度约 8.5，生产托付成熟度约 6.7，综合落在 7.4。** 架构上限很高，但目前最弱的不是 prompt 或 tool 数量，而是 durable execution、安全策略真正执行、分布式事件与真实 Agent eval 门禁。

## 模块地图

```text
Cody / Ask / QA / Draw / Doc Agent / Routine
                    │
                    ▼
          API Agent Runtime Builder
                    │
                    ▼
        Engine → 统一 AgentLoop（native tool_use）
          │             │              │
          │             │              ├─ ProviderRegistry（组件／Tool 路由）
          │             ├─ ToolRegistry + Dispatcher + ProjectAccess
          │             └─ Skill prompt + allowed_tools + progressive disclosure
          │
          ├─ ContextSession → Prompt projection／压缩／恢复
          ├─ ConversationStore → Message tree／leaf CAS／全轨迹
          ├─ SessionStore → 状态、步骤、token、耗时
          ├─ Memory／Routine／Subagent
          └─ 进程内 broadcaster → SSE

控制面：Tack（Models／LLM／Skills／Tools／Memory／Hooks／Workflows）
观测面：Prometheus 指标＋Grafana dashboard＋Task 页面
```

## 分项评分

| 维度 | 权重 | 分数 | 判断 |
| --- | ---: | ---: | --- |
| 架构与领域边界 | 15% | 8.6 | Engine／Loop／ContextSession／Store／Tool／Skill 边界清楚，多 surface 统一而不牺牲富 UI |
| Conversation 与上下文正确性 | 15% | 8.4 | 全轨迹、tool pair 保真、Message tree、leaf CAS、durable compaction、不完整尾轮隔离均达到高水准 |
| Tool／Skill／Provider 扩展性 | 12% | 8.3 | native tool-use、Skill 白名单与中途 `use_skill`、多 Provider／组件／Tool 路由完整；尚无 availability-aware failover／circuit breaker |
| 运行可靠性与分布式能力 | 18% | 6.1 | session／step 持久化良好，但执行仍是 API 进程 goroutine；未找到重启续跑／僵尸 session 回收，SSE broadcaster 也是进程内状态 |
| 安全与治理 | 15% | 6.5 | JWT、owner scope、ProjectAccess fail-closed、全局配置 admin gate 扎实；但 Tool RBAC／HITL 尚未真正生效，Runtime Config secret 明文落 PostgreSQL |
| 测试与质量评测 | 12% | 6.4 | Agent 单元／契约测试丰富；真实 Agent 结果质量、工具选择与成本 A/B 仍为 nightly／手动，不是默认硬门禁 |
| 可观测性与运维 | 7% | 7.3 | session／tool／LLM／token／event-drop 指标和 Grafana 面板齐全；缺 Agent loop 端到端 trace 与 stuck/error/drop/compaction 专项告警 |
| 产品与控制面 | 6% | 7.8 | Tack 定义层台账、任务监控、多 surface 产品接入完整；距离统一 run debugger、评测趋势与审批中心仍有距离 |
| **加权综合** | **100%** | **7.4** | **强 Beta／受控生产** |

## 主要加分项

1. **不是多套 bespoke Agent 拼盘。** Cody、Ask、QA、Draw、Doc Agent 与 Routine 正在共用统一 Harness；表面保留各自体验，执行核收敛到同一 native tool-use Loop。
2. **上下文工程很强。** Prompt projection 不覆盖 raw trajectory；tool_use／tool_result 不切散；超窗先投影减量、再自动压缩；Conversation leaf 使用 CAS 防并发覆盖。
3. **可扩展层次正确。** Tool 是可执行 primitive，Skill 是 prompt＋allowed_tools＋steps 的 playbook；Provider 可按 Loop／Synthesizer／Evaluator／Relay 和单 Tool 路由。
4. **权限边界已有真实现。** ProjectAccess 从可信 actor context 取身份，authorizer 缺失或 actor 缺失时 fail-closed；Agent 配置写端点有管理员检查；匿名访问 Agent config/tools 当前真实返回 401。
5. **工程测试不是空壳。** `pkg/agent` 范围有 148 个 Go 文件、62 个测试文件、287 个 Test／Fuzz 函数；本次 `go test ./pkg/agent/... -cover` 全过，核心 `agent` 53.6%、`contextmanager` 80.9%、`tools` 38.1%、`drawtools` 66.2%。

## 限制综合分的硬问题

### 1. Agent Run 不是 durable execution

`RunAsk`／`RunQA`／`RunCodyChat`／Routine／后台子 Agent 创建 session 后直接用 `go ... context.Background()` 在 API 进程执行。进程 panic 有局部 recovery，但服务器退出、容器重建或节点丢失时，没有 durable worker claim、lease、attempt fencing、startup recovery 或 running-session scavenger。Conversation 可以从安全尾部继续对话，不等于那个 Agent run 会自动续跑。

### 2. 流式事件只在单进程成立

`broadcaster` 用进程内 `map[sessionID][]chan Event`，容量 32，慢订阅者会丢最旧事件；终态只在内存保留 256 个。当前单 server 部署可工作，多副本或重启后 SSE 订阅无法从另一实例完整恢复。

### 3. 取消不是主动中断

取消端点只把数据库状态改成 `canceled`，AgentLoop 在下一轮开始时轮询。正在进行的 provider 请求或 Tool call 不会因这次 DB 更新即时 cancel；而下一轮检测到 canceled 后又调用 `SetFailed`，存在终态语义混杂风险。

### 4. Safety 有分类器，但 Tool RBAC／HITL 没闭环

生产 Loop 会运行危险参数分类与 ProjectAccess；但 `PermissionStore` 默认 admin，Loop 的主 dispatch 路径只检查 `RiskBlocked`，没有调用 `CanExecute`，`NeedsConfirmation` 也无生产调用。当前安全主要依赖 tool allowlist、owner scope、ProjectAccess 和工具自身校验，不是完整的 policy engine＋审批。

### 5. 真实 Agent 质量还不是硬门禁

20 条 eval task 会在默认 Go test 中验证 schema、grader 与权重，但不会真的调用 deployed Agent；真实 A/B benchmark 文档明确是 nightly／手动 label。于是默认 gate 能证明代码、契约和测试通过，却不能证明“改 prompt／retrieval／Tool 路由后，Agent 答案仍正确、成本没有爆、工具轨迹没有退化”。

### 6. Provider Registry 是路由器，不是韧性层

Provider priority、component binding 和 per-tool route 都有，但请求时选择绑定 provider 或 default，没有基于 availability、错误率、预算的自动 failover、circuit breaker、bulkhead 或降载策略。

### 7. Secret 与 Agent trace 尚未到企业级

API response 和 SQL 日志已经掩码／参数化，但 Runtime Config 的 LLM secret 仍明文保存在 PostgreSQL。Agent 指标与 dashboard 完整，尚未看到 Agent Loop 的端到端 OpenTelemetry span 和关键专项告警。

## 达到 8.5／9 分的路线

### 第一阶段：8.2–8.5（推荐先做）

1. 把 Agent Run 从 API goroutine 移到 PostgreSQL durable queue／独立 Agent Worker：claim、lease、heartbeat、attempt fencing、幂等 step、startup scavenger、人工 resume／retry。
2. 建立持久 Agent event log；SSE 用 `Last-Event-ID` 回放，跨副本通过 PostgreSQL LISTEN/NOTIFY 或 Redis Stream 唤醒。
3. 建立真正的 cancel token：terminal-state CAS＋分布式 cancellation，能够 cancel provider HTTP request 和正在执行的 Tool context。
4. 把 Tool risk、真实用户角色、`CanExecute` 与中高风险 HITL approval 接入主 dispatch；无人值守 Routine 继续 fail-closed。
5. 对 Runtime Config secret 做 envelope encryption／KMS，并提供 key rotation。

### 第二阶段：8.7–9.0

1. 把部署端点真实 Agent eval 做成 Agent 相关变更的条件硬门禁：覆盖 Cody／Ask／QA／Draw／Doc Agent／Routine，至少包含正确性、tool trace invariant、pass@k、成本、P95 延迟与失败分类。
2. Provider 增加健康感知 failover、熔断、租户／用户预算、并发 bulkhead 与降载策略。
3. Agent 全链路 tracing：session → round → provider → tool → store；增加 stuck sessions、event drops、compaction failures、tool error rate、token cost、cancel latency 告警。
4. 做容器强杀、网络分区、provider timeout、重复投递、跨副本 SSE、写 Tool 崩溃窗口等故障注入。
5. 用 30 天真实 SLO 证明，而不是仅凭功能清单宣称 9 分。建议门槛：session terminal 收敛 ≥99.9%、无永久 running、取消 P95 <2 秒、SSE 可重放无终态丢失、关键 eval pass^3 达标、成本与延迟有回归棘轮。

## 验证证据与边界

- 源码：统一 Harness、ContextSession、ConversationStore、Tool／Skill／Provider、Routine、Memory、Subagent、权限与控制面调用链。
- 测试：`go test ./pkg/agent/... -cover` 全通过；覆盖率见上。
- 运行产物：`/health` 返回 healthy；`/ready` 返回 PostgreSQL／Neo4j connected；Agent tools/config 匿名请求均 401；关键容器 healthy。
- 同一生产源码 HEAD 的上一轮 pre-push monorepo gate 已通过：后端总覆盖率 47.2%（门槛 45%），前端 223 个测试文件／1536 项测试通过，production build 成功。
- 边界：没有触发真实 LLM、登录、写操作、故障注入或读取正式数据，因此 7.4 带约 ±0.3 不确定度；若真实 eval／SLO 表现优异，分数可上调，反之应下调。

