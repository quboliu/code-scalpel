# 知识图谱 Schema 设计评审报告

## 文档信息

- Task ID: 202605140254-knowledge-graph-schema-review
- 文档类型: 现状梳理 + 缺陷评审(纯分析,不含代码改动)
- 日期: 2026-05-14
- 负责人: utm
- 任务分级: 豁免(纯代码阅读与分析)

---

## 一、评审目标

梳理本仓库知识图谱(Knowledge Graph)的整体 schema 设计,形成两部分结论:

1. **现状梳理**:完整说明 schema 的分层结构、节点/边模型、时态模型、索引体系与迁移机制。
2. **缺陷评审**:基于代码核实(非推断),指出现有设计的缺陷与不足,并给出优先级建议。

本报告所有结论均附带代码证据位置,可逐条复核。

---

## 二、Schema 现状梳理

### 2.1 顶层架构

知识图谱采用 **"语言无关 IR(Protobuf)→ Neo4j 属性图"** 的两层设计:

```
代码分析器(Go / Java) → IR(proto/ir/v1/analysis.proto) → Neo4j 属性图
```

- **IR 层**(`proto/ir/v1/analysis.proto`):语言无关的标准中间表示,所有分析器输出统一格式。
- **图存储层**(`pkg/graph/neo4j/`):把 IR 的 `AnalysisResult` 写入 Neo4j,节点/边/属性的映射逻辑集中在 `writer.go`。

`AnalysisResult` 根消息携带:`project_id`、`commit_hash`、`language`、`analyzer_version`、`analyzed_at`,以及 `nodes` / `edges` / `metrics`。

### 2.2 节点模型(Node / :Entity)

IR 定义 **18 种 NodeType**:Package、File、Class、Struct、Interface、Function、Method、Variable、Constant、Enum、TypeAlias、Field、Parameter、BasicBlock、Module、NamedType、Result、TypeParam。

写入 Neo4j 时采用**双标签**策略(`writer.go` 的 `nodeTypeToLabel`):

- 公共标签 `:Entity`：所有节点统一带上,便于跨类型查询、索引、全文/向量检索。
- 具体类型标签(如 `:Function`、`:Struct`)：每个节点再带一个,便于按类型过滤。

**节点属性**:

- 固定字段:`id`、`name`、`qualified_name`、`project_id`、`content_hash`
- 位置字段(来自 `Location`):`file`、`start_line`、`end_line`、`start_column`、`end_column`
- 可扩展字段:IR 的 `properties`(`map<string,string>`)平铺进节点(如 `signature`、`exported`、`visibility`、`complexity` 等);`coerceProperties` 会把 `"true"/"false"` 和已知数值字段转成原生类型。

**逻辑唯一性键**:`(id, project_id)`——增量写入用 `MERGE` 基于这个组合键 upsert。

### 2.3 边模型(Edge / Relationship)

IR 定义 **32 种 EdgeType**,映射为 Neo4j 关系类型(`writer.go` 的 `edgeTypeToRelType`),大致分四类:

| 类别 | 关系类型 |
| --- | --- |
| 结构包含 | CONTAINS、DEFINES、DECLARES |
| 类型关系 | IMPLEMENTS、EXTENDS、EMBEDS、ALIASES、UNDERLYING、PROMOTES、CONSTRAINS、TYPE_PARAM_OF、FIELD_OF_TYPE、CONVERTS_TO、TYPE_ASSERTS |
| 数据 / 调用流 | CALLS、IMPORTS、REFERENCES、READS、WRITES、INSTANTIATES、RETURNS、ACCEPTS |
| 并发 / 控制流 | CFG_NEXT、CFG_TRUE、CFG_FALSE、SENDS_TO、RECEIVES_FROM、CAPTURES、LAUNCHES、DEFERS、SELECTS、PANICS_WITH |

未识别的类型回落为 `RELATED`。边属性来自 IR edge 的 `properties` map。

### 2.4 时态 / 版本模型

这是 schema 的重点设计,支持"代码随时间演化"的追踪:

- **时态属性**:节点带 `valid_from`、`valid_to`、`last_updated`;失效节点打 `:Deleted` 标签。
- **增量写入三阶段**(`WriteIRIncremental`):
  1. `upsertNodes`：`MERGE` 节点,新建时设 `valid_from`,命中则比对 `content_hash` 判断是否 `_modified`。
  2. `recreateEdges`：删除旧活跃边后重建(边级 MERGE 成本太高)。
  3. `detectDeletions`：本轮未触达的节点标记 `:Deleted` 并设 `valid_to`。
- **content_hash**:`ComputeContentHash` 基于类型 + 限定名 + 语义属性算 64-bit hash,**刻意排除位置/注释**,所以代码移动不算变更。
- **Snapshot 节点**:`:Snapshot` 是独立的元数据节点(非关系),记录每次分析的 `version`、`commit_hash`、节点/边计数、增删改统计。`GetSnapshotDiff` 靠时态属性算两个时间点之间的 added/removed/modified。

### 2.5 索引体系

- **普通索引**(`EnsureIndexes`):`:Entity(project_id, id)`、`(project_id, qualified_name)`、`(project_id, file)`,以及每种类型标签的 `project_id` 索引;另有 `Snapshot` 与时态属性索引。
- **全文索引**(`EnsureFulltextIndex`):`entity_fulltext`,覆盖 `name / qualified_name / signature`。
- **向量索引**(`EnsureVectorIndex`):`entity_embedding`,在 `:Entity(embedding)` 上,cosine 相似度,维度可配——服务于 RAG 检索。

### 2.6 Schema 迁移机制

`migration.go` 用一个 `:SchemaVersion {key:'current'}` 节点记录版本,`AutoMigrate` 按 `migrations` 列表顺序应用。目前 3 个版本:

- v1:基础节点索引
- v2:Snapshot 索引 + 时态属性索引
- v3:Entity 全文索引

---

## 三、缺陷与不足评审

下列问题均经代码核实,按严重程度分组,每条标注证据位置。

### 3.1 正确性 / 一致性缺陷(最高优先)

**缺陷 1:完全没有唯一性约束(CONSTRAINT)**

- 现象:`grep CONSTRAINT pkg/` 零结果,只有 INDEX。`(Entity.id, project_id)` 的唯一性纯靠应用层 `MERGE` 保证,数据库不兜底。
- 加剧因素:全量路径 `WriteNodes` 用的是 `CREATE` 而非 `MERGE`(`writer.go:431`)。一旦 `ClearProject` 没清干净、或两个 worker 并发写同一项目,就会产生重复节点,且数据库不会报错。
- 建议:增加 `CREATE CONSTRAINT ... REQUIRE (n.id, n.project_id) IS UNIQUE`。

**缺陷 2:嵌入向量陈旧(stale embedding)**

- 现象:增量写入时 `_modified` 节点走 `ON MATCH SET n += row`(`writer.go:161`),`row` 不含 embedding,旧向量被保留;而 `GetEntityTextsForEmbedding` 只挑 `embedding IS NULL`(`client.go:500`)。
- 后果:**内容变了的实体永远不会重新嵌入**,向量检索 / RAG 返回过时语义。
- 根因:`content_hash` 已能检测到 modified,却没被用来把 embedding 置空。

**缺陷 3:两条写入路径语义不一致**

- `WriteIR`:Clear + `CREATE`,**不写** `valid_from / last_updated / content_hash`。
- `WriteIRIncremental`:`MERGE` + 完整时态属性。
- 后果:全量路径产出的节点是"半残"的,后续 diff / snapshot / 增量逻辑碰到这些节点行为未定义。

### 3.2 时态模型的盲区

**缺陷 4:边没有时态属性、没有 id**

- 整个 `valid_from / valid_to / :Deleted` 体系只覆盖节点。增量写入靠"删光活跃边再重建"(`recreateEdges`)。
- 后果:
  - `SnapshotDiff` 无法表达边级变更——新增/删除一条 `CALLS` 关系在 diff 里完全看不到。
  - 大项目下 `recreateEdges` 是 O(全部边) 的写放大,是明确的性能热点。
  - 边上的属性(call site location 等)每轮重建,历史无法追溯。

**缺陷 5:墓碑(`:Deleted`)只增不减**

- 失效节点只打标签不清理,没有 GC / 归档机制。
- 后果:库会无限膨胀;查询里到处得手写 `WHERE NOT n:Deleted`(`analysis.go` 内数十处),漏一个就读到脏数据。

### 3.3 多租户 / 隔离

**缺陷 6:边不带 `project_id`**

- 现象:`SET r = row.props`,而 `props` 只含边自身属性,`project_id` 在 `row` 里但从未写到 `r` 上。边只能通过两端节点间接归属项目。
- 风险点:变长路径查询(`[:CALLS*1..n]`,`analysis.go:454/475`)的**中间节点没有 project_id 约束**。目前因为边只连同项目节点而"碰巧正确",但极其脆弱。

**缺陷 7:无物理隔离**

- 所有项目同一个 Neo4j database,纯靠 property 过滤。
- 风险:租户一多,索引选择性下降、单点故障爆炸半径覆盖全租户。可考虑 Neo4j composite database 或每项目一库。

### 3.4 Schema 演进 / 类型安全

**缺陷 8:属性 schema 是隐式的、靠硬编码维护**

- IR 的 `properties` 是 `map<string,string>` 全平铺进节点。类型转换靠 `coerceProperties` 里写死的字段名白名单(`writer.go:631`),`isSemanticProp` 是写死的黑名单。
- 风险:新增一个数值属性若忘了改 Go 代码,Neo4j 里就存成字符串,排序/过滤静默出错。

**缺陷 9:未识别类型静默降级**

- `nodeTypeToLabel` 未知 → `Unknown`,`edgeTypeToRelType` 未知 → `RELATED`,**不告警**。
- proto 注释声称支持 Python,但没有 Python 特有节点类型。分析器升级时会丢信息且无人察觉。

**缺陷 10:迁移只能前进、且是 best-effort**

- `SchemaVersion` 只有 `Up` 没有 `Down`。
- v2 的索引创建失败只 `slog.Warn`(`migration.go:43`),但版本号照样被记为"已应用"——索引实际没建成,schema 状态与记录不符。

### 3.5 元数据完整性

**缺陷 11:实体无溯源信息**

- `commit_hash` / `analyzer_version` 只挂在 `Snapshot` 节点上,单个 `Entity` 回答不了"我来自哪个 commit"。
- `AnalysisMetrics` 在 IR 里有定义,但似乎没落进图。

**缺陷 12:diff 靠时间戳窗口而非指纹比对**

- `GetSnapshotDiff` 用 `valid_from / last_updated` 落在时间窗口里判断 added/modified(`snapshot.go:158`)。
- 风险:边界场景(同一秒内多次写、时钟回拨)下判定会漂。有了 `content_hash` 其实可以做更精确的实体级比对。

---

## 四、优先级建议

| 优先级 | 缺陷 | 理由 |
| --- | --- | --- |
| P0 | #1 唯一约束缺失、#2 embedding 陈旧 | 直接导致数据错误 / 检索结果错误 |
| P1 | #4 边时态缺失、#5 墓碑无 GC、#3 双写入路径不一致 | 影响 diff 功能正确性与长期可用性 |
| P2 | #6 边无 project_id、#8 隐式 schema | 当前"碰巧能用",但属于定时炸弹 |
| P3 | #7 物理隔离、#10 迁移回滚 | 规模 / 运维成熟度问题 |

---

## 五、关键结论

1. **整体设计合理**:IR 做语言无关抽象,Neo4j 双标签 + 时态属性支撑版本演化,三类索引分别服务结构查询、关键词检索与 RAG,分层清晰。
2. **最紧迫的两个问题是数据正确性问题**:缺乏唯一性约束(#1)和嵌入向量陈旧(#2),建议优先处理。
3. **时态模型只做了一半**:节点有完整时态,边完全没有(#4),导致 SnapshotDiff 无法表达边级变更,且增量写入存在写放大热点。
4. **多处"碰巧能用"的脆弱设计**:边无 `project_id`、属性 schema 隐式硬编码——当前可用,但随规模与语言扩展会暴露。

---

## 六、后续建议

本报告仅为分析评审,未产生任何代码改动。建议针对 P0 缺陷分别立项,走完整 A 级工作流(需求分析 → 现状分析 → 方案设计 → 改动 → 验证 → 闭环):

- 立项 1:为 `:Entity` 增加 `(id, project_id)` 唯一性约束,并统一全量/增量写入路径(覆盖缺陷 #1、#3)。
- 立项 2:基于 `content_hash` 在增量写入时失效 modified 节点的 embedding,使其重新进入嵌入队列(覆盖缺陷 #2)。
- 后续可再评估边时态模型(#4)与墓碑 GC(#5)的方案。
