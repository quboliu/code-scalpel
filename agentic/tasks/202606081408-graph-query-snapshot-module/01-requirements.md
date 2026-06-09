# 01 需求分析

## 文档信息

- Task ID: 202606081408-graph-query-snapshot-module
- 需求标题: 图谱查询 / 子图快照深模块（GraphStore 端口 + Catalog 外层）
- 日期: 2026-06-08
- 负责人: utm（设计主持：Claude Code，Design-It-Twice 四版并行）
- 关联: 架构走查候选 #2（+ #6 RAG 可测折入）；GOAL.md §4/§5；ADR 0005（增量分析）；候选 #1（irv1 schema）相邻

## 1. 需求背景

### 1.1 业务背景

GOAL.md §5 把「局部子图快照（subgraph snapshot）」点名为知识图谱对 LLM 的**核心价值**：agent 取出一块局部子图＝拿到代码状态的结构化快照，胜过 grep+读源码。§4 又把图谱作为面向人的「地图」。图谱是产品中枢。

### 1.2 触发原因

架构走查发现：**没有"子图快照"这个模块**。取数能力散在 `pkg/graph/neo4j/client.go`（3017 行、26 方法）的一堆彼此重叠的 bespoke getter 里，且被 4 个调用方拿去经裸逃生口**各自手拼 Cypher**。

### 1.3 当前痛点（证据见 02）

- **三轴重复**：同一批 ~30 个图谱动词在 **agent tools / MCP / HTTP service** 三处各声明一遍。
- **Cypher 泄漏 + 不安全**：service.go 用 `fmt.Sprintf` 字符串插值拼 CFG Cypher；graph_advanced.go 裸 `ExecuteRead`+手写 MATCH；RAG 让 LLM 生成 Cypher；mcp 直接暴露 `execute_cypher`。安全只靠**关键字黑名单** + 人肉把 `{project_id:$pid}` 抄进每条查询。
- **不可测**：`pkg/rag` 直连具体 `*neo4j.Client`，RRF 融合逻辑离了 live Neo4j 无法单测（候选 #6）。
- **接口浅而大**：26 方法、各返回异构形状，无统一"快照"概念，每单位接口学习成本换到的 leverage 低。

## 2. 目标与非目标

### 2.1 目标

- 立一个**图谱查询 / 子图快照深模块**：小接口藏掉全部 Cypher 构造 + project_id 隔离 + 只读安全 + 结果整形。
- 把安全/隔离/只读从"字符串黑名单 + 人肉纪律"变成**类型层结构保证**。
- 让 **RAG / agent 工具 / CFG service 脱离 live Neo4j 可单测**（注入内存 adapter）。
- 让 agent-tool / MCP / HTTP 三处重复声明**塌缩成数据驱动的薄 adapter**（单一自描述真源）。
- 设计**扛得住未来**：CI/CD 动态/观测边、coverage、版本化/增量快照（ADR 0005）、跨项目、全景——可加而不破接口。
- 取数动词向「子图快照」原语 + 收敛返回名词靠拢。

### 2.2 非目标

- 不一把梭重写 3017 行 client——按垂直切片渐进迁移，对等才 cutover（memory `feedback_no_function_loss_elegant_refactor`）。
- 不改对外 HTTP 契约语义（迁移期保持等价）。
- 不在本任务内做候选 #1（统一 IR 校验）——仅在 Plan 绑定 irv1 枚举处相邻接触。
- 不引入第二个图数据库后端（端口设计为其留口，但不实现）。

## 3. 用户故事

1. 作为**写 RAG 的人**，我希望能注入一个内存图谱 fake，以便不起 Neo4j 就能单测 RRF 融合/检索逻辑。
2. 作为**写 agent 工具 / MCP 的人**，我希望图谱动词只有一处真源（自描述目录），以便三个表面不再各声明一遍、不再 drift。
3. 作为**LLM / agent**，我希望「取 X 周围的子图快照」是一等能力，以便结构化取证而非 grep+读源码。
4. 作为**维护者**，我希望 project_id 隔离与只读是类型保证，以便不可能写出越权/写操作/字符串插值注入。
5. 作为**未来做 CI/CD 动态观测 / 增量分析的人**，我希望加动态边层、版本化快照、跨项目不破现有调用方。
6. 作为**安全/运维**，我希望 Cypher 只有一个作者（端口适配器），逃生口单点可审计可关停。

## 4. 输入与输出

### 4.1 输入

- 调用方：pkg/rag、pkg/agent/tools、pkg/api/graph、pkg/mcp。
- 依赖：Neo4j（跨网络自有依赖，DEEPENING 类别 3）；irv1 NodeType/EdgeType 枚举（proto/ir/v1）。

### 4.2 输出

- 新包：图谱查询深模块 + 端口 + 两 adapter（neo4j / 内存）。
- 对外行为：迁移期与现状等价（事件/HTTP/工具结果）。
- 可测性：RAG/工具/CFG 经内存 adapter 单测。

## 5. 影响范围

- 涉及模块：`pkg/graph/neo4j`（降级为 adapter）、新查询包、`pkg/rag`、`pkg/agent/tools`、`pkg/mcp`、`pkg/api/graph`。
- 涉及接口：内部端口 + 外层 Catalog/角色接口（非对外 HTTP 变更）。
- 数据/存储：无 schema 变更（读路径重构）。
- 部署：后端重建；无迁移。

## 6. 约束条件

- 技术约束：Neo4j=远程自有→ports&adapters；两 adapter（prod+test）= 真 seam。只读/scope/参数化为结构保证。
- 兼容性约束：迁移期等价；对等才 cutover；不丢功能。
- 工程纪律：垂直切片、每片端到端可验；真实 endpoint 症状级验证（memory `feedback_verify_real_not_simulate`）；凭证不落盘（`feedback_llm_creds_handling`）。
- 风险等级：接近 P 级（公共读路径大重构）——按 P 级附加要求（回滚/灰度/监控）。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对 |
| --- | --- | --- | --- |
| 大重构丢功能/行为漂移 | 高 | 中 | 切片化 + 逐动词对等测 + 对等才删旧路 |
| 抽象漏（Plan 撑不满 Cypher）致再泄漏 | 中 | 中 | 隔离 RawReader 逃生口 + 每次 raw 使用记 backlog 回收 |
| 端口过度抽象/过度设计 | 中 | 中 | 切片 0/1 先落最小端口，能力按需加；零默认未来字段 |
| scope 注入漏致跨租户泄漏 | 高 | 低 | memstore 断言 row∈scope，单测兜底；scope 为必填参数 |
| 迁移周期长、与其他改动冲突 | 中 | 中 | 独立 worktree / 小步 commit；strangler 渐进 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联故事 |
| --- | --- | --- | --- |
| AC-1 | 端口结构安全 | GraphStore 无写方法；scope 必填；参数 typed（无字符串插值路径） | US-4,6 |
| AC-2 | RAG 可测 | RRF 融合经内存 fake 单测通过，零 Neo4j | US-1 |
| AC-3 | 三轴塌缩 | agent-tool + MCP 由自描述目录数据驱动，动词单一真源 | US-2 |
| AC-4 | 子图快照一等 | 取子图/调用关系等收敛为快照原语 + 收敛返回名词 | US-3 |
| AC-5 | 未来字段不破接口 | Layers/Snapshot/跨项目为零默认字段，v1 调用不变 | US-5 |
| AC-6 | 逃生口收口 | 裸 Cypher 仅经单一 RawReader；service.go 字符串插值消除 | US-6 |
| AC-7 | 等价 cutover | 迁移动词逐项对等；真实 endpoint 冒烟通过 | 全部 |

## 9. 结论

- 进入现状分析：是（四版 Design-It-Twice 已完成证据收集，见 02）。
- 设计：hybrid（D 骨架 + B plan + C 外层 + A 纪律），见 03。
- 阻塞：无。切片 0/1 接口细节进 grilling 钉死。
