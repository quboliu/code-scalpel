# 方案设计

## 文档信息

- Task ID: 202603231600-rag-pipeline-enhancement
- 日期: 2026-03-23

## 总体架构

```
用户问题
  → [新增] 查询理解（符号提取 + 意图判断）
  → [改进] 三路并行检索:
    ├─ 向量语义检索（已有）
    ├─ [新增] 全文关键词检索（Neo4j fulltext index）
    └─ 图谱邻居扩展（已有）
  → [改进] 三路 RRF 融合
  → [新增] 父上下文注入
  → 代码上下文装配（已有）
  → LLM 生成（已有）
  → [新增] 管线观测数据收集
```

## 变更点清单

### 变更 1: Neo4j 全文索引 + 搜索 (client.go)

新增两个方法:

```go
// EnsureFulltextIndex 在 Entity 节点上创建全文索引
func (c *Client) EnsureFulltextIndex(ctx context.Context) error
// 索引字段: name, qualified_name, signature, file
// 使用: CREATE FULLTEXT INDEX entity_fulltext FOR (n:Entity) ON EACH [n.name, n.qualified_name, n.signature]

// FulltextSearch 执行全文关键词搜索
func (c *Client) FulltextSearch(ctx context.Context, projectID string, query string, topK int) ([]VectorSearchResult, error)
// 使用: CALL db.index.fulltext.queryNodes('entity_fulltext', query)
// 过滤 project_id，返回 topK 结果
```

### 变更 2: 查询理解 (retriever.go 新增)

```go
// QueryAnalysis 从用户问题中提取有用信号
type QueryAnalysis struct {
    OriginalQuery string
    Symbols       []string // 提取的代码标识符 (驼峰、下划线命名)
    Keywords      string   // 用于全文检索的关键词串
    IsStructural  bool     // 是否为结构性查询（调用链、依赖等）
}

// analyzeQuery 正则提取代码标识符
func analyzeQuery(query string) QueryAnalysis
```

使用正则提取规则:
- 驼峰命名: `[A-Z][a-z]+(?:[A-Z][a-z]+)+` → getUserById
- 下划线命名: `[a-z]+(?:_[a-z]+)+` → get_user_by_id
- 点号路径: `[\w]+(?:\.[\w]+)+` → pkg.handler.CreateUser
- 反引号包裹: `` `[\w.]+` ``

### 变更 3: 三路检索 (retriever.go 改进)

```go
func (r *HybridRetriever) Retrieve(ctx, projectID, query, topK) ([]RetrievalResult, *RetrievalMetadata, error)
```

新增返回 `*RetrievalMetadata`:
```go
type RetrievalMetadata struct {
    VectorHits   int     `json:"vector_hits"`
    KeywordHits  int     `json:"keyword_hits"`
    GraphHits    int     `json:"graph_hits"`
    FusedTotal   int     `json:"fused_total"`
    VectorMs     int64   `json:"vector_ms"`
    KeywordMs    int64   `json:"keyword_ms"`
    GraphMs      int64   `json:"graph_ms"`
    FusionMs     int64   `json:"fusion_ms"`
}
```

检索流程:
1. `analyzeQuery(question)` → 提取符号
2. 并发执行三路:
   - 向量检索: `VectorSearch(embedding, topK)`
   - 关键词检索: `FulltextSearch(keywords, topK)` （使用提取的符号 + 原始问题）
   - 图谱邻居: `GetNeighborEntities(top5 向量结果)`
3. 三路 `RRFFuse(vector, keyword, graph)`

### 变更 4: 三路 RRF (reranker.go 改进)

```go
func RRFFuse3(vectorResults, keywordResults, graphResults []RetrievalResult) []RetrievalResult
```

- 三路独立 RRF 分数叠加
- 关键词精确匹配额外加权 1.3x（标识符精确命中很可能是用户要找的）

### 变更 5: 管线观测数据 (types.go + pipeline.go)

```go
type PipelineMetadata struct {
    Steps []PipelineStep `json:"steps"`
    TotalMs int64        `json:"total_ms"`
}

type PipelineStep struct {
    Name       string  `json:"name"`
    Channel    string  `json:"channel"`    // "vector", "keyword", "graph", "rerank", "context", "llm"
    HitCount   int     `json:"hit_count,omitempty"`
    Confidence float64 `json:"confidence,omitempty"`
    DurationMs int64   `json:"duration_ms"`
    Detail     string  `json:"detail,omitempty"`
}
```

Pipeline.Answer() 收集每步数据，在 AnswerResult 中新增:
```go
type AnswerResult struct {
    Answer   string
    Cypher   string
    Sources  []RetrievalSource
    Pipeline PipelineMetadata // 新增
}
```

### 变更 6: 父上下文注入 (context.go 改进)

在 `enrichWithSourceCode()` 中，如果结果是 Method 类型:
1. 查询 `MATCH (m:Entity {id: $id})<-[:HAS_METHOD]-(parent:Entity)` 获取父结构体
2. 获取父结构体的源码片段
3. 作为前置上下文添加到 Method 的 snippet 前

### 变更 7: API 层传递管线数据 (service.go + handler.go)

- QAResponse 新增 `Pipeline *PipelineMetadata` 字段
- SSE 新增 `pipeline` 事件，在 `retrieval` 之前发送
- JSON 模式直接在响应体中包含

### 变更 8: 前端使用真实数据 (qa/page.tsx)

- 从 API 响应中读取 `pipeline` 字段
- 用真实数据构建 ExecutionChain，不再前端推导
- 如果后端没返回 pipeline 数据（降级），才用前端推导逻辑

## 兼容性影响

- API 响应新增字段，向后兼容（旧客户端忽略新字段）
- Neo4j fulltext index 是增量添加，不影响已有索引
- RRFFuse3 是新函数，不删旧函数

## 回滚方案

Git revert 即可。fulltext index 可手动 `DROP INDEX entity_fulltext`。

## 验证方案

1. `go build ./...` 编译检查
2. `go test ./pkg/rag/...` 单元测试
3. 前端 `npm run build`
4. 手动验证：问标识符查询、看管线数据
