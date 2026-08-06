# 01 需求分析

## 背景

上一轮已把 `/api/v1/projects/:id/graph/knowledge` 从 204 占位升级为真实 UA `kind: "knowledge"` 读模型。但 v1 仍复用 `Service.GetProjectGraph`，而该接口原本服务于普通图 UI，有节点类型抽样、`max_nodes` 配额和边数量限制，不适合作为 UA 全量 producer 的长期 facts source。

## 目标

- 为 Cards UA KnowledgeGraph producer 增加专用 Neo4j facts 查询源。
- Neo4j 仍是唯一事实源；新查询只是读取事实并转换为 UA 读模型。
- 避免受 `GetProjectGraph` 的 UI 抽样策略影响。
- 使用稳定图谱 ID，而非 Neo4j `elementId`，提升刷新和后续跨视图关联稳定性。
- 尽量纳入 File、Package、Function、Method、Struct、Interface、Class、Enum、Type、Constant、Variable 等适合 UI 展示的节点。
- 过滤低层或噪声过强的关系类型，避免 CFG / BasicBlock 等污染 UA 视图。

## 非目标

- 本轮不新增数据库表或持久化 materialized view。
- 本轮不调用 LLM 生成解释。
- 本轮不重写前端 Knowledge layout。

## 用户故事

作为用户，我希望 Cards Knowledge 视图读取的是面向 UA 的原生 facts 源，而不是被大地图 UI 抽样后的图，这样后续搜索、路径、节点详情、tour、知识解释都能基于稳定且完整的事实层继续升级。

## 输入输出

- 输入：项目 ID、当前登录用户、Neo4j 中的项目图谱。
- 输出：与上一轮一致的 UA `CardsUaKnowledgeGraphResponse` JSON。

## 影响范围

- `pkg/graph/neo4j`：新增专用 facts 查询。
- `pkg/api/graph`：producer 改用专用查询并补充测试。
- 前端理论无需改动，除非新 facts 输出触发现有 guard / adapter 边界。

## 约束

- 必须保持鉴权路径不变。
- 必须保留无 Neo4j client 时返回 204 的 fallback。
- 必须避免 dangling edge 和 self-loop。
- 响应 payload 需要有上限，不能一次性把超大图无限输出。

## 风险

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| 查询过宽导致响应慢 | Cards Knowledge 视图加载变慢 | 节点 limit、边 limit、类型过滤、排序稳定 |
| 稳定 ID 与当前前端关联不一致 | 选择/关系展示错乱 | builder 测试覆盖稳定 ID 和边端点 |
| 文件/符号数量过多 | 画布拥挤 | 默认上限与类型优先级排序 |
| 边类型过多 | UI 噪声过强 | 跳过 CFG/低层关系，保留语义关系 |

## 验收

- `/graph/knowledge` 不再调用 `Service.GetProjectGraph` 作为输入。
- 新 Neo4j 查询返回稳定 `n.id` 节点 ID 和稳定边端点。
- 后端测试覆盖 facts 查询结果到 UA builder 的转换。
- 真实 API 仍返回 `kind=knowledge` 且无 dangling edge。
- 3000 Cards Knowledge 视图仍可渲染，console error 为 0。
