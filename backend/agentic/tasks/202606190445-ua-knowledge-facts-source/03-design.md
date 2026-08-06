# 03 方案设计

## 候选方案

### 方案 A：继续调高 `GetProjectGraph` maxNodes

- 优点：改动最小。
- 缺点：仍然是 UI 抽样，不解决事实源定位错误。

### 方案 B：新增专用 Neo4j facts 查询，实时派生 UA graph

- 优点：不新增存储，不改变事实源，能快速摆脱 UI 抽样。
- 缺点：仍是请求时实时查询，需要控制上限和性能。

### 方案 C：新增持久化 UA read model

- 优点：性能最好，适合最终大图。
- 缺点：涉及 schema、worker、版本失效、重建策略，本轮范围过大。

## 最终方案

采用方案 B，作为进入方案 C 前的干净中间层。

## 后端设计

1. 在 `pkg/graph/neo4j` 新增专用查询：

```go
func (c *Client) GetProjectKnowledgeFacts(ctx context.Context, projectID string, maxNodes int) (*GraphData, error)
```

2. 节点查询策略：

- 只读取当前项目且非 Deleted 节点。
- 严格使用稳定 `n.id`；缺失 `n.id` 的节点不进入 UA facts source。
- 输出适合知识视图的节点类型，跳过 BasicBlock、Parameter、Result 等低层节点。
- 排序按类型优先级、名称、稳定 ID，保证响应稳定。
- 默认上限沿用 producer 内部上限，并预留后续 query 参数化空间。

3. 边查询策略：

- 从已选 `nodeIds` 出发查询关系，只保留两端都在已选节点集合内的关系。
- 跳过 self-loop。
- 跳过 CFG / AST / 过低层控制流关系。
- 关系类型保留原 Neo4j type，交给 builder 映射为 UA edge type。
- 边数量上限与节点数量成比例，例如 `maxNodes * 4`。

4. API service：

- `GetCardsUaKnowledgeGraph` 不再调用 `GetProjectGraph`。
- 改为调用 `s.neo4jClient.GetProjectKnowledgeFacts`。
- 增加 adapter 将 `neo4j.GraphData` 转为 `GraphResponse`，复用现有 builder。
- 缓存 key 使用 `cards-knowledge:<projectID>:<graphVersion>`，与普通 graph cache 分开。

## 前端设计

本轮前端不改。上一轮已允许 `related` knowledge edge，当前 guard/adapter 足够消费新 producer 输出。

## 测试设计

- Neo4j 查询 helper 的单元测试如果难以无 Neo4j 跑通，则至少覆盖：
  - adapter 从 `neo4j.GraphData` 到 `GraphResponse` 的稳定 ID 保留。
  - builder 输出无 dangling edge / self-loop。
  - service 无 Neo4j client 仍返回 204。
- 保留上一轮 UA builder 测试。
- 真实部署后用 API 和浏览器验证。

## 回滚

revert 本任务 commit 后，`/graph/knowledge` 回到上一轮的 `GetProjectGraph` v1 producer。

## 高风险附加说明

- 风险评估：新增只读 Neo4j 查询，影响 Cards optional source；若查询慢，可能拖慢 Cards Knowledge 加载。
- 回滚方案：revert commit。
- 灰度建议：观察 `/graph/knowledge` 响应时间、payload size、节点/边数量和浏览器 console error。
- 监控观察点：Neo4j query latency、server 5xx、frontend diagnostics、Knowledge canvas 渲染耗时。
