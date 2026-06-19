# 03 方案设计

## 候选方案

### 方案 A：直接在 builder 里读取数据库

- 优点：调用点少。
- 缺点：builder 会混入 I/O，不利于测试和复用。

### 方案 B：service 层读取语义资产，builder 只做纯合并

- 优点：I/O 与转换分离，测试更简单。
- 缺点：需要新增少量 DTO / helper。

### 方案 C：新增持久化 UA semantic read model

- 优点：长期最佳。
- 缺点：涉及 schema / worker，本轮范围过大。

## 最终方案

采用方案 B。

## 数据流

```text
Neo4j facts -> GraphResponse -> BuildCardsUaKnowledgeGraph
DB semantic assets -> CardsUaSemanticAssets -> MergeCardsUaSemanticAssets
```

## Lexicon 映射

- `EntryKind=concept` -> UA `topic`
- `EntryKind=symbol` -> UA `entity`
- ID:
  - `lexicon:concept:<term-id>`
  - `lexicon:symbol:<term-id>`
- `summary`: `Definition` 优先，缺失时用 `Usage`。
- `knowledgeMeta`:
  - `category`
  - `content`
  - `entryKind`
  - `scope`
  - `scopeRef`
  - `domain`
  - `aliases`
  - `evidence`
- 边:
  - Lexicon term -> scope/file/package/code node：`mentions`
  - 只连向已存在节点，避免 dangling。
- 读取策略：
  - 优先读取 latest succeeded `artifact_runs(track=lexicon)` 对应 `analysis_version` 的 term。
  - 如果该 succeeded 版本没有 term rows，则回退到项目最新已落库 term。
  - 每次请求在 base graph cache 之上重新加载语义资产，避免 Lexicon 更新被 base graph cache 长时间遮蔽。

## Insights 映射

- Hot package/file/function -> `claim`
- Cross package call -> `claim`
- Cyclic package -> `claim`
- `summary` -> `source`
- ID:
  - `claim:insight:<kind>:<stable-key>`
  - `source:graph-insights:<stable-key>`
- `summary` 和 `knowledgeMeta.content` 写入可读说明。
- 边：
  - claim -> 相关 code node：`mentions`
  - claim -> graph insight source：`cites`
  - claim -> project/topic：可后续补；本轮只连已存在节点。

## 限量策略

- Lexicon terms: 默认最多 120。
- Insight claims: 每类最多 8。
- 所有语义节点按 kind、term/title、id 稳定排序。

## 测试方案

- 纯 builder/merge 测试：
  - 给定基础 code graph，合并 Lexicon topic/entity 与 claim。
  - 验证 duplicate node 跳过或稳定处理。
  - 验证 dangling edge 不输出。
- service 查询测试：
  - 空语义资产不影响输出。
- 自动化：
  - `go test ./pkg/api/graph`
- 真实验证：
  - 重新部署 `server`。
  - curl `/graph/knowledge`，确认 `lexicon:*`、`claim`、`source` 和 `cites` 数量。
  - puppeteer 打真实 3000 Cards Knowledge，确认 canvas 节点/边渲染且 console error 为 0。

## 回滚

revert 本任务 commit；producer 回到仅 Neo4j facts source。

## 高风险附加说明

- 风险评估：只读 DB 查询和 JSON payload 解析，风险主要是 payload 格式差异。
- 回滚方案：revert commit。
- 灰度建议：观察 `/graph/knowledge` 节点/边数量、响应耗时、frontend diagnostics。
- 监控观察点：semantic asset count、decode error、browser console error。
