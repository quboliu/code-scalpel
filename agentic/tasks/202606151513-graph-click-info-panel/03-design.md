# 方案设计：图谱点击详情面板

## 候选方案

### 方案 A：所有详情全部由后端重新查询

后端为 package/file/symbol 分别查询 Neo4j、源码和关系，再返回完整面板数据。

优点：前端简单。缺点：重复已有 GeoJSON 事实，首点延迟高；package 文件结构需要新增较多查询；与地图当前高亮用的前端关系索引容易不一致。

### 方案 B：前端从 GeoJSON 构造事实，后端只负责解释缓存

前端点击后使用已加载 GeoJSON 构造 package/file/symbol 事实；文件源码走既有 files API；文件图走既有 graph/file API；新后端端点只接收实体上下文，按实体 key + context hash 懒生成并缓存解释。

优点：改动集中，地图事实与面板一致；LLM 失败不影响结构化信息；无需重复实现源码读取。缺点：后端解释依赖前端传入上下文，需要做大小限制和 hash。

### 方案 C：完全前端解释，不落库

只在前端展示确定性文本，不做持久化。

优点：最小改动。缺点：不满足用户要求的懒加载和后端存储。

## 最终方案

采用方案 B。

## 数据模型

新增 `internal/models.GraphMapEntityInsight`，表名 `graph_map_entity_insights`。

核心字段：

- `project_id`
- `entity_kind`：`package` / `file` / `symbol`
- `entity_key`：包名、文件路径或符号 ID
- `context_hash`：前端传入上下文的 SHA-256
- `title`
- `context_json`
- `answer`
- `source`：`llm` / `fallback`
- `model_name`
- `error_message`
- `created_at` / `updated_at`

唯一索引：`project_id + entity_kind + entity_key + context_hash`。

## API 设计

新增：

```text
POST /api/v1/projects/:id/graph/map/insight
```

请求：

```json
{
  "kind": "symbol",
  "key": "symbol-id",
  "title": "HandleRequest",
  "context": {
    "summary": "...",
    "facts": [],
    "relations": []
  },
  "refresh": false
}
```

响应：

```json
{
  "kind": "symbol",
  "key": "symbol-id",
  "title": "HandleRequest",
  "answer": "...",
  "source": "llm",
  "model": "deepseek-chat",
  "cached": true,
  "context_hash": "...",
  "generated_at": "..."
}
```

行为：

- `refresh=false` 且缓存命中：直接返回数据库记录。
- 缓存未命中：构造 prompt；LLM 可用则生成；LLM 不可用或失败则生成确定性 fallback；然后写库。
- `refresh=true`：跳过旧缓存，重新生成并 upsert。
- context JSON 限制大小，超限返回 400 或截断 prompt。

## 前端设计

新增 `GraphInfoPanel` 和 `graphInfoApi`：

- `MapLibreView` 新增 `selectedEntity` 状态。
- 点击 package：保留包高亮，打开面板，展示包名、岛屿数、文件数、分散度、包内文件列表。
- 点击 file：清理符号焦点，打开面板，展示文件路径、包名、符号列表、文件图摘要、完整源码。
- 点击 symbol：保留现有 `focusSymbol` 地图高亮，打开面板，展示符号名、类型、文件、LOC、起止行、入边/出边、邻居节点和逐条关系说明。
- 面板首次挂载时调用 `/graph/map/insight`，返回后显示解释；重复点击同一实体由后端缓存。
- 文件内容通过 `api.files.content` 读取，文件图通过 `api.graph.fileGraph` 读取，失败时在面板内局部显示错误。

## 实施切片

1. 后端模型、DTO、service、handler、路由和单测。
2. GeoJSON 符号补充 `startLine/endLine`，文件 building 的 `packageId` 使用后端已算出的 fallback package。
3. 前端 API 类型和 client 方法。
4. 前端实体索引、点击状态和 `GraphInfoPanel`。
5. 验证、部署、真实页面点击冒烟。

## 兼容性

- 新 endpoint 不影响现有 graph API。
- GeoJSON 只新增属性，不删除旧字段。
- 旧包高亮、符号关系高亮继续保留。

## 回滚方案

- 代码回滚即可停用新面板和新 API。
- 新表 `graph_map_entity_insights` 可保留，不影响旧代码；如需彻底回滚，可在维护窗口手动 drop。
- 若 LLM 生成造成延迟，可只保留 fallback 或前端关闭 insight 请求。

## 灰度与监控

- 先在本地 `192.168.67.3:3000` 验证点击链路。
- 观察 server 日志中的 insight 生成错误、请求耗时和数据库写入错误。
- 若模型 provider 不可用，应看到 `source=fallback`，不应出现 5xx。
- 面板打开和关闭不应产生前端 console error。

## 验证方案

- `go test ./pkg/api/graph`
- `go test ./...`
- `make test-frontend`
- `cd web/app && npx tsc --noEmit`
- 部署后用 Chromium/Puppeteer 点击 package、file、symbol，验证左侧面板、缓存命中、源码显示和符号关系说明。
