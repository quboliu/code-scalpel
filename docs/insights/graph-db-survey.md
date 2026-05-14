# 图数据库小调研

## 1. 目标

本文档用于快速比较主流图数据库、主流图查询语言，以及结合当前项目现状给出选型建议。

当前项目背景：

- 已经使用 Neo4j 作为图存储
- 当前图模型偏 Property Graph
- 主要诉求是代码语义图、查询、可视化、后续可能扩展增量更新和更强可观测性

说明：

- 下文中的“产品能力”主要基于官方文档
- 下文中的“优缺点判断”和“推荐”包含结合当前项目场景的工程推断

## 2. 主流图数据库概览

### 2.1 Neo4j

定位：

- 最成熟的 Property Graph 数据库之一
- 核心查询语言是 Cypher
- 当前 Cypher 正向 ISO GQL 收敛

优点：

- 上手快，Cypher 可读性强，开发效率高
- 生态成熟，文档、驱动、可视化、社区都比较完善
- 很适合“知识图谱、依赖关系、路径查询、多跳分析、应用开发”
- 对当前项目最贴合，因为你们已经在用 Neo4j + 类 Cypher 查询方式

缺点：

- 大规模分布式弹性扩展能力不如 JanusGraph 这类分布式架构路线
- 企业特性和更完整能力往往依赖商业版本
- 如果未来追求极大规模在线图分析，成本和架构可能会成为约束

适合：

- 中小到中大型图应用
- 团队更关注开发效率而不是自建分布式图基础设施
- Property Graph 为主的知识图谱与业务图

### 2.2 Amazon Neptune

定位：

- AWS 托管图数据库
- 同时支持 Property Graph 和 RDF
- 官方支持 Gremlin、openCypher、SPARQL

优点：

- 托管式，省运维
- 同时支持多种图查询语言，迁移和兼容性较灵活
- 如果整体基础设施已经在 AWS，上云集成会比较顺
- 对高可用、备份、托管能力较友好

缺点：

- 强绑定 AWS
- 调优和可控性不如自建系统
- 成本结构对长期高负载场景需要仔细评估
- 开发体验和生态心智通常不如 Neo4j 那么统一

适合：

- 已经在 AWS 上，希望减少数据库运维
- 既可能做 Property Graph，也可能做 RDF
- 对托管和合规有明确要求

### 2.3 JanusGraph

定位：

- 开源、分布式、可横向扩展的图数据库
- 常与 Cassandra、HBase、Bigtable、Elasticsearch 等配套
- 查询语言路线主要是 Gremlin / TinkerPop

优点：

- 面向超大规模图，扩展性强
- 开源，没有商业锁定
- 适合非常大的图和高并发遍历场景
- 与大数据组件配合能力强

缺点：

- 架构复杂，运维复杂度明显更高
- 学习和调优成本高
- 需要团队具备较强分布式系统与基础设施能力
- 开发体验通常不如 Neo4j 直接

适合：

- 超大规模图
- 团队能接受 Cassandra/HBase/ES 一整套复杂度
- 更看重开源和横向扩展，而不是快速交付

### 2.4 TigerGraph

定位：

- 面向企业级大规模实时图分析
- 强调原生并行图计算和实时性能
- 官方主打 GSQL，也在强调 openCypher / GQL 支持

优点：

- 强调实时图分析、并行执行和大规模性能
- 对欺诈检测、实时推荐、实体解析这类高性能场景有吸引力
- 官方对企业级落地、分析型场景表述很强

缺点：

- 生态和开发者心智普及度不如 Neo4j/Cypher
- GSQL 有一定专有性
- 商业化和平台锁定倾向更明显
- 对你们这种“代码知识图谱平台”来说，未必比 Neo4j 带来明显收益

适合：

- 极强实时分析诉求
- 企业预算充足
- 更偏图分析平台而非通用知识图谱开发

### 2.5 ArangoDB

定位：

- 多模型数据库，不只是图数据库
- 图能力建立在文档和边集合之上
- 查询语言是 AQL

优点：

- 多模型统一，文档、KV、搜索、图可以放在一套系统里
- AQL 一套语言可同时处理文档和图
- 如果业务本身就高度依赖文档模型，图只是其中一部分，会比较方便

缺点：

- 图数据库不是唯一核心定位
- 对“纯图场景”的开发体验和生态，不一定优于 Neo4j
- 团队需要接受 AQL 这条独立语言路线

适合：

- 既要文档数据库，又要图能力
- 想减少数据库种类
- 图只是系统能力的一部分，而不是唯一核心

## 3. 一张对比表

| 数据库 | 模型重心 | 主要语言 | 优点 | 缺点 | 适合度 |
| --- | --- | --- | --- | --- | --- |
| Neo4j | Property Graph | Cypher | 开发效率高，生态成熟，最适合知识图谱应用开发 | 扩展和商业成本要权衡 | 很高 |
| Amazon Neptune | Property Graph + RDF | Gremlin / openCypher / SPARQL | 托管、省运维、多语言支持 | AWS 绑定、成本需评估 | 中高 |
| JanusGraph | 分布式 Property Graph | Gremlin | 超大规模、开源、可横向扩展 | 运维复杂、开发门槛高 | 中 |
| TigerGraph | 高性能图分析 | GSQL / openCypher / GQL | 实时分析强、并行能力强 | 平台锁定较强、专有性高 | 中 |
| ArangoDB | 多模型 | AQL | 文档+图一体化 | 纯图体验未必最优 | 中 |

## 4. 主流图数据库语言

### 4.1 Cypher

定位：

- Property Graph 领域最主流的声明式查询语言之一
- Neo4j 官方语言
- 当前与 ISO GQL 高度接近

优点：

- 可读性强，模式匹配直观
- 对节点、关系、路径查询表达力强
- 学习曲线相对平缓，适合应用开发
- 对你们这种“代码实体 + 调用关系 + 定义关系”的图非常自然

缺点：

- 不同数据库对 openCypher/Cypher 兼容度不完全一致
- 在特别复杂的程序化遍历或算法表达上，不如 Gremlin 灵活

适合：

- 知识图谱
- 依赖分析
- 路径搜索
- 应用层查询开发

### 4.2 GQL

定位：

- 图数据库查询语言的 ISO 国际标准
- 可以视为图领域的“SQL 标准化方向”
- 当前 Cypher 与 GQL 高度收敛

优点：

- 标准化方向明确
- 长期看有利于跨产品迁移与行业统一
- 对团队中长期技术路线更稳

缺点：

- 生态仍在过渡期
- 各厂商实际实现进度不完全一致
- 真正“纯 GQL 心智”的工程实践还没有 Cypher 成熟

适合：

- 做中长期标准化规划
- 希望降低未来语言锁定风险

### 4.3 Gremlin

定位：

- Apache TinkerPop 的图遍历语言
- 既可做 OLTP，也可做 OLAP 风格遍历
- 更像“图遍历 DSL”

优点：

- 表达力强，适合复杂遍历和程序式控制
- TinkerPop 生态下可移植性好
- 对分布式图和复杂 traversal 很强

缺点：

- 心智负担比 Cypher 大
- 可读性通常不如声明式图查询
- 团队日常业务开发和维护成本更高

适合：

- JanusGraph/TinkerPop 生态
- 很复杂的遍历控制
- 团队对 traversal 编程比较熟

### 4.4 SPARQL

定位：

- W3C 标准
- 面向 RDF 图和语义网

优点：

- 语义网、知识表示、RDF/OWL 生态标准化强
- 适合本体、推理、语义互操作
- 标准成熟，结果格式和协议也规范

缺点：

- 对一般业务开发者不够友好
- 对 Property Graph 开发场景不如 Cypher 直接
- 如果你们的数据本质不是 RDF，会增加建模成本

适合：

- RDF 知识图谱
- 本体建模
- 语义网/标准化数据交换

### 4.5 AQL

定位：

- ArangoDB 的统一查询语言
- 不只查图，也查文档、边集合和多模型数据

优点：

- 一套语言覆盖多模型
- 对“文档+图”混合系统很方便
- 图遍历可和过滤、文档处理一起写

缺点：

- 不是图领域事实标准
- 团队需要额外学习成本
- 图语义表达的直观度通常不如 Cypher

适合：

- 选 ArangoDB 的团队
- 多模型一体化需求明显的场景

### 4.6 GSQL

定位：

- TigerGraph 语言
- 强调类 SQL 语法、并行和算法表达

优点：

- 面向大规模图分析的表达能力强
- 强调并行、性能和算法开发

缺点：

- 专有性较强
- 生态通用性弱于 Cypher / Gremlin / SPARQL
- 人才与社区广度有限

适合：

- TigerGraph 平台内部深度使用
- 企业级高性能图分析

## 5. 一张语言对比表

| 语言 | 风格 | 主要适用模型 | 优点 | 缺点 |
| --- | --- | --- | --- | --- |
| Cypher | 声明式 | Property Graph | 易学、直观、适合应用开发 | 厂商兼容度仍有差异 |
| GQL | 标准声明式 | Property Graph | 标准化、长期方向明确 | 实际生态仍在过渡 |
| Gremlin | 遍历式 / DSL | Property Graph | 表达力强、适合复杂 traversal | 维护和学习成本高 |
| SPARQL | 声明式 | RDF | 标准成熟、适合语义网 | 对一般业务开发不够友好 |
| AQL | 多模型统一查询 | 文档 + 图 | 一套语言覆盖多模型 | 不是图领域通用标准 |
| GSQL | 类 SQL + 图算法 | TigerGraph 图模型 | 性能和并行导向强 | 专有性强 |

## 6. 结合当前项目的推荐

### 6.1 我对当前项目的主推荐

推荐结论：

- 短中期继续使用 `Neo4j + Cypher`
- 语言规划上关注 `Cypher -> GQL` 的兼容路线

原因：

1. 你们当前已经基于 Neo4j 落地，迁移成本不低
2. 当前项目核心是代码语义图，不是 RDF 语义网
3. 你们最需要的是开发效率、可视化、查询表达力、生态成熟度
4. Cypher 对“函数调用关系、定义关系、文件归属关系、路径查找”非常合适
5. 未来如果考虑标准化，Cypher 与 GQL 的收敛方向是加分项

### 6.2 如果未来要换库，我的第二选择

第二推荐看部署形态：

- 如果未来全栈上 AWS：优先考虑 `Amazon Neptune`
- 如果未来追求超大规模自建分布式图库：再考虑 `JanusGraph`

原因：

- Neptune 更像“降低运维成本”的选择
- JanusGraph 更像“换取规模上限，但要接受复杂度”的选择

### 6.3 我不建议当前阶段优先切到的路线

- 不建议现在切 `SPARQL/RDF` 路线
  原因：你们当前是代码语义关系图，不是以 RDF 本体互操作为核心
- 不建议现在切 `JanusGraph + Gremlin`
  原因：复杂度会大幅上升，但当前项目规模和团队收益未必匹配
- 不建议现在切 `TigerGraph + GSQL`
  原因：平台锁定和专有语言成本较高，收益不够确定

## 7. 给你们项目的实际建议

### 7.1 近期建议

- 继续以 Neo4j 为主
- 查询语言继续围绕 Cypher 设计
- 新设计尽量避免绑定 Neo4j 私有特性过深
- 业务层逐步形成自己的“图查询接口层”，而不是把查询语句散落在各处

### 7.2 中期建议

- 把节点和边的业务主键体系补齐
- 为未来增量更新和版本快照设计 schema
- 对查询做分类：
  - 在线页面查询
  - 运维排查查询
  - 图分析离线查询

### 7.3 长期建议

- 关注 GQL 标准落地情况
- 如果图规模和写入压力显著上升，再评估是否：
  - 保留 Neo4j 做在线查询
  - 另加分析型图库或图计算链路

## 8. 最终结论

如果只给一个结论：

当前项目最稳妥、最合理的路线仍然是 `Neo4j + Cypher`。

如果只给一个备选：

- 云上托管优先看 `Amazon Neptune`
- 自建超大规模优先看 `JanusGraph`

如果只给一个语言方向：

当前优先 `Cypher`，中长期关注 `GQL`。

## 9. 参考资料

以下链接为本次整理时使用的官方资料：

- Neo4j Cypher: https://neo4j.com/docs/cypher/
- Neo4j GQL conformance: https://neo4j.com/docs/cypher-manual/current/appendix/gql-conformance/
- Amazon Neptune query languages: https://docs.aws.amazon.com/neptune/latest/userguide/access-graph-queries.html
- JanusGraph overview: https://janusgraph.org/
- Apache TinkerPop Gremlin: https://tinkerpop.apache.org/gremlin.html
- TigerGraph GSQL: https://www.tigergraph.com/gsql/
- TigerGraph product overview: https://www.tigergraph.com/
- ArangoDB graph traversals in AQL: https://docs.arango.ai/arangodb/3.12/aql/graph-queries/traversals/
- W3C SPARQL 1.1 Overview: https://www.w3.org/2009/sparql/docs/sparql11-overview/
