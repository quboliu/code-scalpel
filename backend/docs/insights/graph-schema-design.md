# 图数据库 Schema 设计说明

## 1. 文档目标

本文档描述当前项目在 Neo4j 中的实际图模型设计，包括：

- 当前节点与边的物理 schema
- 写入和查询模式
- 索引设计
- 当前设计的优点与边界
- 从失效性、时效性、增量更新角度看存在的不足
- 建议的后续演进方向

本文档基于当前代码实现整理，代码事实来源主要是：

- [pkg/graph/neo4j/client.go](/home/quboliu/WorkSpace/code-scalpel/pkg/graph/neo4j/client.go)
- [pkg/graph/neo4j/writer.go](/home/quboliu/WorkSpace/code-scalpel/pkg/graph/neo4j/writer.go)
- [proto/ir/v1/analysis.proto](/home/quboliu/WorkSpace/code-scalpel/proto/ir/v1/analysis.proto)

## 2. 当前设计总览

当前 Neo4j schema 采用的是一种比较直接的“统一实体超类 + 具体语义标签 + 项目级隔离”设计。

核心特点：

- 所有代码实体节点都会带上统一标签 `Entity`
- 每个实体再根据 IR 节点类型带上一个具体标签，例如 `Package`、`Function`、`Class`
- 所有节点都通过 `project_id` 做逻辑隔离
- 所有关系都仅在同一个 `project_id` 内建立
- 每次写入一个项目的新图数据前，会先清空该项目已有图数据，再全量重建

一句话总结：

当前 schema 不是“版本化图谱”，而是“按项目分区的当前态全量覆盖图谱”。

## 3. 节点模型

### 3.1 统一超类标签

所有节点写入时都会带 `Entity` 标签。

写入模式等价于：

```cypher
CREATE (n:Entity:<SpecificLabel>)
SET n = row
```

这意味着：

- `Entity` 是所有实体的共同入口
- `<SpecificLabel>` 用于表达该实体的语义类型

### 3.2 具体节点标签

当前由 IR NodeType 映射得到的 Neo4j 标签如下：

| IR NodeType | Neo4j 标签 |
| --- | --- |
| PACKAGE | `Package` |
| FILE | `File` |
| CLASS | `Class` |
| STRUCT | `Struct` |
| INTERFACE | `Interface` |
| FUNCTION | `Function` |
| METHOD | `Method` |
| VARIABLE | `Variable` |
| CONSTANT | `Constant` |
| ENUM | `Enum` |
| TYPE_ALIAS | `TypeAlias` |
| FIELD | `Field` |
| PARAMETER | `Parameter` |
| 其他未知类型 | `Unknown` |

### 3.3 节点公共属性

每个节点当前至少会写入这些公共属性：

| 属性 | 类型 | 说明 |
| --- | --- | --- |
| `id` | string | 分析结果内部节点 ID |
| `name` | string | 短名称 |
| `qualified_name` | string | 全限定名 |
| `project_id` | string | 所属项目 ID |
| `file` | string | 所在文件路径，若有 location |
| `start_line` | int | 起始行，若有 location |
| `end_line` | int | 结束行，若有 location |

此外，IR 节点上的 `properties` 会被直接展开成 Neo4j 节点属性。

这意味着节点属性是“固定公共字段 + 动态扩展字段”的混合模型。

### 3.4 节点唯一性语义

当前代码层面默认把 `(project_id, id)` 视为节点定位键。

但是要注意：

- 当前只创建了索引，没有创建唯一约束
- 写入使用 `CREATE`，不是 `MERGE`

因此从数据库层面讲，当前并没有强约束保证 `(project_id, id)` 唯一。

## 4. 关系模型

### 4.1 当前关系类型

当前由 IR EdgeType 映射得到的关系类型如下：

| IR EdgeType | Neo4j 关系类型 |
| --- | --- |
| CONTAINS | `CONTAINS` |
| DEFINES | `DEFINES` |
| CALLS | `CALLS` |
| IMPORTS | `IMPORTS` |
| IMPLEMENTS | `IMPLEMENTS` |
| EXTENDS | `EXTENDS` |
| EMBEDS | `EMBEDS` |
| REFERENCES | `REFERENCES` |
| RETURNS | `RETURNS` |
| ACCEPTS | `ACCEPTS` |
| READS | `READS` |
| WRITES | `WRITES` |
| INSTANTIATES | `INSTANTIATES` |
| 未知类型 | `RELATED` |

### 4.2 关系写入模式

关系写入时的匹配条件是：

```cypher
MATCH (source:Entity {id: row.source_id, project_id: row.project_id})
MATCH (target:Entity {id: row.target_id, project_id: row.project_id})
CREATE (source)-[r:REL_TYPE]->(target)
SET r = row.props
```

说明：

- 关系只会在同一项目内建立
- 当前不支持跨项目边
- 关系同样使用 `CREATE`，没有去重
- 边属性来自 IR edge properties

## 5. 项目隔离模型

当前图数据是“多项目共享一个 Neo4j database，但通过 `project_id` 做逻辑隔离”。

主要表现为：

- 所有节点写入时都带 `project_id`
- 所有边创建时 source 和 target 都要求同 `project_id`
- 查询图谱时显式按 `project_id` 过滤
- 清理旧图时按 `project_id` 批量 `DETACH DELETE`

这个设计实现简单，适合当前单库多项目场景。

## 6. 索引设计

当前代码会自动创建以下索引：

| 索引名 | 作用 |
| --- | --- |
| `idx_entity_project_id` | `(:Entity {project_id, id})` 组合索引 |
| `idx_package_project` | `(:Package {project_id})` |
| `idx_function_project` | `(:Function {project_id})` |
| `idx_struct_project` | `(:Struct {project_id})` |
| `idx_interface_project` | `(:Interface {project_id})` |

当前索引设计的意图很明确：

- 优先优化项目内实体定位
- 优先优化最常见的实体查询

但它仍然偏基础，尚未覆盖：

- `qualified_name`
- `file`
- 常见关系两端过滤
- 版本维度
- 时间维度

## 7. 查询模型

### 7.1 当前 API 图查询

当前图查询逻辑是两步：

1. 先按 `project_id` 取一批节点
2. 再取这批节点之间的边

节点查询大致是：

```cypher
MATCH (n)
WHERE n.project_id = $projectId
RETURN n, elementId(n) AS eid
LIMIT $maxNodes
```

边查询大致是：

```cypher
MATCH (a)-[r]->(b)
WHERE a.project_id = $projectId
  AND b.project_id = $projectId
  AND elementId(a) IN $nodeIds
  AND elementId(b) IN $nodeIds
RETURN elementId(a) AS source, elementId(b) AS target, type(r) AS type, properties(r) AS properties
LIMIT $maxEdges
```

### 7.2 查询层的一个重要细节

API 返回给前端的节点 ID 使用的是 Neo4j `elementId(n)`，而不是业务属性 `n.id`。

这带来两个后果：

- 前端展示和交互是稳定的，只要这次查询结果内部自洽即可
- 但 `elementId` 不是业务稳定主键，重建图后会变化，不适合做长期引用

## 8. 写入模型

当前写入流程是：

1. 统计项目已有节点数
2. 按批次 `DETACH DELETE` 清理当前项目图
3. 批量创建节点
4. 批量创建边

这是一种典型的“全量重建”模型。

### 8.1 优点

- 实现简单
- 一致性语义容易理解
- 不需要复杂 diff
- 出问题时容易回放整个分析结果

### 8.2 代价

- 大项目重建成本高
- Neo4j 写入峰值压力大
- 没有历史版本
- 无法表达“这个节点刚刚失效”而只能直接删除

## 9. 当前设计的优点

从当前项目阶段看，这个 schema 有几个明显优点：

- 语义清晰：节点/边类型和 IR 一一对应
- 落地快：不需要复杂图建模即可支撑前端展示
- 项目隔离明确：`project_id` 过滤简单直接
- 对多语言友好：只要分析器都产出统一 IR，就能进入同一图库
- 便于调试：清库重建比增量合并更容易定位问题

## 10. 当前不足

下面这部分是当前 schema 最值得警惕的地方。

### 10.1 缺少真正的数据库级唯一约束

当前只有索引，没有唯一约束。

这会导致：

- 理论上可能写出重复节点
- 理论上可能写出重复关系
- 一旦清理不彻底或重复执行写入，库内可能出现重复数据

### 10.2 没有版本维度

当前 schema 只有 `project_id`，没有这些维度：

- `snapshot_id`
- `analysis_run_id`
- `commit_hash`
- `analyzed_at`
- `source_object_key`

这意味着图谱只表达“当前最后一次写入结果”，不表达：

- 这是哪个 commit 的图
- 这是哪一次分析产出的图
- 旧图和新图的差异是什么

### 10.3 失效性表达能力弱

如果从“失效性”或“时效性”角度看，当前模型最大的问题是：

- 节点和边没有 `valid_from`
- 没有 `valid_to`
- 没有 `is_active`
- 没有“被新版本淘汰”的状态

所以当前数据一旦更新，旧图不是“失效”，而是被直接删除。

这在排查问题时有明显缺点：

- 无法回答“某个函数关系是什么时候消失的”
- 无法回答“这条边是在这次分析失效，还是之前就不存在”
- 无法做历史回溯
- 无法比较两个版本的图变化

### 10.4 完全不支持增量更新

当前写入是：

- 先删全项目图
- 再重建全项目图

因此不存在真正的增量更新能力。

从增量更新角度，当前不足包括：

- 不能只更新受影响文件
- 不能只更新受影响子图
- 不能保留未变化节点的 identity
- 不能进行局部重跑
- 无法对图进行 patch 式修正

这会直接带来：

- 写入成本随图规模线性增大
- 大图更新慢
- 频繁分析时数据库抖动明显
- 前端依赖的 `elementId` 每次重建都可能变化

### 10.5 关系层没有稳定身份

当前关系没有独立主键，没有版本键，也没有哈希键。

因此关系只能被“删掉再重建”，不能被精确追踪。

这会影响：

- 关系 diff
- 关系级别审计
- 关系级别变更追踪
- 增量 upsert

### 10.6 查询返回的 `elementId` 不适合作为长期业务 ID

当前 API 返回的图节点 ID 来自 `elementId(n)`。

这对单次页面展示是够用的，但有几个隐患：

- 重建后 ID 变化
- 无法跨分析轮次稳定引用同一个节点
- 不适合作为缓存键
- 不适合作为前端持久收藏或深链接标识

### 10.7 标签和属性较松散

当前节点属性里有一部分是通用属性，一部分来自分析器动态注入。

这虽然灵活，但也带来问题：

- 属性集合不稳定
- 不同语言同类型节点字段可能不一致
- 前端和查询层很难依赖严格 schema
- 缺少字段级规范文档

### 10.8 缺少面向失效/变更分析的辅助实体

当前图里没有显式建模这些对象：

- `Project`
- `Snapshot`
- `AnalysisRun`
- `Commit`
- `SourceArchive`

这导致图谱本身只保存“代码实体图”，没有保存“图谱是如何生成的上下文”。

## 11. 从失效性角度看，当前最核心的问题

如果把问题聚焦到你提的“失效性”，当前最大短板有三条：

### 11.1 无法表达“失效”，只能表达“当前不存在”

这两者并不相同。

- “当前不存在”只说明你现在查不到
- “失效”说明它过去存在，现在被新版本替换或移除

当前 schema 只有前者，没有后者。

### 11.2 无法做历史对比

因为旧图直接被清掉，所以系统无法天然支持：

- 上一版 vs 当前版
- 某个调用边第一次出现是什么时候
- 哪个版本引入了循环依赖

### 11.3 无法做面向变化的告警

例如这些需求当前都很难直接支持：

- 某个核心接口在本次分析中消失
- 某个包调用边数突然暴涨
- 某个结构体字段被删除

## 12. 从增量更新角度看，当前最核心的问题

### 12.1 写入模型天然是全量覆盖

这意味着 schema 设计本身没有预留增量合并能力。

### 12.2 没有稳定业务主键体系

要做增量更新，通常至少需要：

- 节点稳定 key
- 关系稳定 key
- 版本键
- diff 依据

当前只具备“项目内节点 id”这一半能力，而且数据库侧没有唯一约束兜底。

### 12.3 没有 source-to-entity 的精细映射层

虽然节点上有 `file` 字段，但没有明确的“文件 -> 实体 -> 关系影响范围”维护策略。

因此即使知道一个文件改了，也没有现成机制只重算它影响的子图。

## 13. 建议的演进方向

如果后续要把图库做得更稳，建议按下面顺序演进。

### 13.1 第一步：补唯一约束和稳定键

建议新增：

- `CONSTRAINT entity_project_node_id IF NOT EXISTS FOR (n:Entity) REQUIRE (n.project_id, n.id) IS UNIQUE`

并考虑给关系构造稳定哈希键，例如：

- `edge_key = hash(project_id + rel_type + source_id + target_id + semantic_signature)`

### 13.2 第二步：引入快照层

建议增加显式快照维度：

- `snapshot_id`
- `analysis_run_id`
- `commit_hash`
- `analyzed_at`

最少可以先做到：

- 节点和边都带 `snapshot_id`
- 查询“当前图”时只看最新 snapshot
- 历史 snapshot 保留一段时间

### 13.3 第三步：把“当前态”和“历史态”分开

一种常见做法是双层模型：

- 当前态图：供前端快速查询
- 历史快照图：供回溯、diff、审计

这样可以同时兼顾：

- 查询效率
- 历史可追踪性
- 增量演进能力

### 13.4 第四步：为失效性增加显式字段

可以考虑给节点和边补这些字段：

- `valid_from`
- `valid_to`
- `is_active`
- `first_seen_at`
- `last_seen_at`

这样系统就能表达：

- 一个实体何时出现
- 何时最后一次被观察到
- 是否已经失效

### 13.5 第五步：从“整库重建”演进到“快照 + 差异更新”

建议目标不是一步切到复杂 patch，而是分阶段：

1. 先保留历史快照
2. 再做 snapshot diff
3. 最后对热点路径做增量 upsert

这比直接改成复杂增量写入稳得多。

## 14. 结论

当前 Neo4j schema 对“单项目当前态代码图展示”是够用的，优点是简单、直观、容易落地。

但如果目标升级为：

- 可追踪历史变化
- 表达实体失效
- 做增量更新
- 支撑更稳定的大规模图写入

那么当前 schema 还明显不够。

最关键的结构性短板是：

- 没有唯一约束
- 没有版本维度
- 没有失效表达
- 没有关系稳定键
- 没有增量更新模型

因此，当前更适合被定义为：

“面向当前态展示的全量重建图模型”

而不是：

“面向历史追踪和增量演进的长期图谱 schema”
