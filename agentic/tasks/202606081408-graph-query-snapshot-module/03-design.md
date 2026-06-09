# 03 方案设计

## 文档信息

- Task ID: 202606081408-graph-query-snapshot-module
- 日期: 2026-06-08
- 负责人: utm
- 方法：Design-It-Twice（四版并行 subagent）→ 对比 → hybrid

> 本文档记决策（接口/seam/分层），不钉死文件路径。架构词汇按 LANGUAGE.md（Module/Interface/Seam/Adapter/Port/Depth）。

## 1. 设计目标

立一个图谱查询/子图快照**深模块**：小接口藏掉 Cypher+隔离+只读+整形；安全为结构保证；RAG/工具/CFG 可脱 Neo4j 单测；三轴重复塌缩；未来维度可加不破接口。

## 2. 候选方案对比（四版 Design-It-Twice）

| 版本 | 形状 | 最强处 | 代价 | 取用 |
| --- | --- | --- | --- | --- |
| A 极简 | `Snapshot(spec)`+`RawRead` 两方法；动词=接口外 free-func 配方 | 最小最深；未来维度=零值 spec 字段 | 聚合撑不住→丢 RawRead；跨项目要改接口 | 取其**纪律**（配方=薄预设、逃生口隔离） |
| B 极致灵活 | 声明式 `Engine.Query(spec)`+`Capabilities()`；绑 irv1 枚举 | 最面向未来（动态边/版本/跨项目=零默认字段）；能力发现生成工具 schema | spec 重；过度设计/漏抽象风险 | 取其**声明式 Plan + irv1 绑定 + 零默认未来字段 + Capabilities** |
| C 精选目录 | ~15 命名配方+`Recipes()` 自描述；返回收敛 4 名词 | 独家塌缩三轴重复；返回收敛保持深 | 易退化成换名 client | 取其**外层自描述目录 + 返回名词收敛** |
| D 端口适配器 | 外缝=角色接口；内缝=`GraphStore.Query(scope,Query{Plan|Raw})`（读只读/scope 必填/typed param） | 安全=结构保证；RAG 可测；可换后端 | 两层；Plan 撑不满 Cypher→逃生口 | 取其**骨架（两条缝 + 结构安全端口 + 两 adapter）** |

## 3. 最终方案：分层 hybrid（D 骨架 + B plan + C 外层 + A 纪律）

```
外层 Catalog（调用方学这个）
  · 收敛 4 返回名词：Snapshot(子图快照) / Card(实体详情) / Match(检索) / Insight(聚合)
  · 自描述 Recipes()/Capabilities() → agent-tool+MCP+HTTP 数据驱动塌缩（C+B）
  · 调用方按【角色接口】依赖（SearchReader/TraversalReader/InsightReader/CFGReader/RawReader）（D）
        │ 每个 recipe = 一行薄预设，编译成 ↓
中层 深模块
  · recipe → 声明式 QueryPlan（A 纪律 + B spec），Plan 绑 irv1 NodeType/EdgeType
  · Layers / Snapshot(版本) / ProjectIDs 为零默认未来字段（B）
  · row→domain 映射、排序、截断、provenance 都在此一处
        │ 只经 ↓ 一个端口取数
内层 端口 GraphStore.Query(ctx, scope, Query{Plan|Raw})（D）
  · 结构安全：无写方法（只读）/ scope 必填参数（隔离）/ 参数 typed（注入不可表达）
  ├─ neo4jstore(prod)：Plan→参数化 Cypher，全系统唯一 Cypher 作者
  └─ memstore(test)：plan 在内存图上解释；断言 row∈scope；拒绝 raw dialect
逃生口 RawReader：裸/LLM 生成 Cypher 单点隔离；memstore 拒之（制造去逃生口压力）
```

### 选择理由

- D 端口把安全/隔离/只读从黑名单+人肉变**类型层保证**（兑现 GOAL"可靠" + 候选 #6 RAG 可测）。
- C 自描述外层独家消灭当前最痛的"动词三处声明"。
- B 声明式 Plan + irv1 绑定 + 零默认未来字段扛动态边/版本/跨项目/全景。
- A 纪律保证它是深模块而非换名 client（配方薄、逃生口隔离）。
- 四者取舍点不打架，是干净分层。

## 4. 实施切片（垂直切片 / tracer bullet，对等才 cutover）

| 编号 | 切片 | 类型 | 被阻塞于 | 独立验证 |
| --- | --- | --- | --- | --- |
| S-0+S-1 | `SearchReader` 缝 + neo4jstore/memstore；RAG 切到缝 → "RAG 脱 Neo4j 单测"头牌 | HITL | — | ✅ land 69109db5 |
| S-2 | `TraversalReader`+`InsightReader` 缝；graph_advanced 两工具脱裸 ExecuteRead | AFK | S-1 | ✅ land 66138a1d，内存 fake 单测 |
| S-3 | `CFGReader` 缝；封 service.go CFG 字符串插值（`$funcId` 参数化） | AFK | S-2 | ✅ land 8f607469，参数化注入安全 live 验证 |
| S-4 | `RawReader` 逃生口收口（5 调用方，ExecuteCypherQuery 仅剩 adapter） | AFK | S-2 | ✅ land 9e534093 |
| S-5 | agent-tool + MCP 改 `Recipes()` 数据驱动塌缩三轴重复 | HITL | S-2 | ⏸ **延期独立 follow-up**（见 04 §5） |
| S-4+ | 未来：Layers(动态边)/Snapshot(版本)/跨项目 | — | S-2 | ⏸ 按需开，无消费者不造死代码（缝留零默认扩展位） |

> 实际执行：第一波 S-0+S-1（RAG 可测）；第二波 S-2/S-3/S-4（封尽 Cypher 泄漏）。S-5 与 S-4+ 延期（理由 04 §5 / 05 §3）。核心摩擦（候选 #2/#6）已由 S-1..S-4 全封并真实 endpoint 验证。

## 5. grilling 已钉死的决策（2026-06-08）

1. **端口返回形状 = 形态化 + `RawRead(RowSet)` 逃生口**（已定）。理由：memstore 自然好写（BFS 直出领域结构，不必伪造表格）= 兑现"RAG 可测"；Cypher 解码与查询构造在 neo4jstore 内聚，schema 改动波及锁在一处、memstore 绝缘；通用行只留给逃生口。详见 grilling 记录。
   - 形态化对迭代/扩充友好：加动词不碰端口；形态内加料（动态边/版本/跨项目/coverage）= 加零默认 Plan 字段 + Properties map；唯"全新结果形态"才加端口方法（罕见，且有 RawRead 兜底原型化）。
2. **Plan 绑 irv1 = 直绑 `irv1.NodeType/EdgeType` 枚举**（单一真源，接候选 #1；加新 kind 一处加全链路见）。
3. **逃生口 = 独立 `RawReader` 角色接口**；memstore `ErrUnsupported` 拒之；neo4jstore 集中只读校验 + project_id 注入。
4. **S-1 "对等" = 纯委托指向**：SearchReader 三方法逐一委托现有 client 同名方法（结果同构），加内存 fake 单测覆盖融合逻辑 + live QA 冒烟无回归即对等。
5. **角色接口按需引入**：S-1 仅落 `SearchReader`（RAG 所需）；TraversalReader/InsightReader/CFGReader/RawReader 随各自切片再加（不预先全建）。
6. **包落点（已定）**：`pkg/graph/query`（域类型 + 角色接口）+ `pkg/graph/query/neo4jstore`（prod adapter）+ `pkg/graph/query/memstore`（test adapter）。

## 6. 兼容性 / 回滚 / 监控（P 级附加，详见 04）

- 兼容：迁移期 strangler，新旧并存；对等才删旧路；对外 HTTP/工具契约不变。
- 回滚：切片独立 commit，`git revert`；旧路在对等前不删。
- 灰度：按调用方逐个切（先 RAG，再 tools/MCP，再 CFG）。
- 监控：图查询时延/错误、RAG 命中、跨租户断言（memstore 测期）。

## 7. 设计结论

- 可实施：是，按 S-0..S-3 切片。
- 边界：仅读路径；写路径（分析落库）不动；不实现第二后端/未来层（留口）。
- 待补：第 5 节 grilling 决策 → 回填本文档 + 进 S-0/1 实施。
