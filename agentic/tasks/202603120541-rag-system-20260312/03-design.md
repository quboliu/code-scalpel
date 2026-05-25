# 方案设计：RAG 系统

## 候选方案对比

| 方案 | 说明 | 优点 | 缺点 |
|------|------|------|------|
| A: Neo4j 原生向量索引 | 在 Entity 节点上存储 embedding，使用 Neo4j 5.11+ 向量索引 | 无需新基础设施，graph+vector 同一查询 | 性能上限低于专用向量数据库 |
| B: 独立向量数据库 | 引入 Milvus/Qdrant | 高性能向量检索 | 运维复杂度高，增加基础设施 |

**选择方案 A**：避免引入新组件，Neo4j 原生向量索引对当前规模足够。

## 最终方案

### 4 阶段实施

#### Phase 1: Embedding 基础设施
- 新增 `EmbeddingProvider` 接口 + OpenAI 实现
- AST 语义分块（复用图谱实体边界）
- Neo4j 向量索引创建 + embedding 写入

#### Phase 2: Hybrid Retrieval Pipeline
- 向量检索 `VectorSearch()`
- Graph Retrieval 增强
- RRF 融合排序

#### Phase 3: Context Assembly + Generation
- 源码提取 + 结构化上下文组装
- 增强 QA system prompt
- SSE 流式 LLM 支持

#### Phase 4: QA 前端
- QA 对话页面
- SSE 流式展示

## 变更点清单

### 新增文件
| 文件 | 说明 |
|------|------|
| `pkg/generation/embedding.go` | EmbeddingProvider 接口 + OpenAI 实现 |
| `pkg/rag/types.go` | RAG 类型定义 |
| `pkg/rag/retriever.go` | HybridRetriever |
| `pkg/rag/reranker.go` | RRF 融合 + 图距离加权 |
| `pkg/rag/context.go` | 上下文组装 |
| `pkg/rag/pipeline.go` | RAG pipeline 编排 |
| `web/app/src/app/(dashboard)/projects/[id]/qa/page.tsx` | QA 对话页面 |

### 修改文件
| 文件 | 说明 |
|------|------|
| `internal/config/config.go` | 新增 EmbeddingConfig |
| `pkg/graph/neo4j/client.go` | 向量索引创建 + VectorSearch |
| `pkg/graph/neo4j/writer.go` | embedding 异步生成和写入 |
| `pkg/api/graph/service.go` | AskQuestion 改为 RAG pipeline |
| `pkg/api/graph/handler.go` | SSE streaming 支持 |
| `pkg/api/graph/dto.go` | 更新 QA 请求/响应类型 |
| `pkg/generation/deepseek.go` | 新增 streaming completion |
| `pkg/api/router.go` | 注入 RAG 依赖 |
| `web/app/src/lib/api.ts` | 新增 SSE QA 调用 |

## 接口/数据结构变更

### 新增 Embedding 配置
```go
type EmbeddingConfig struct {
    Provider   string // "openai"
    Model      string // "text-embedding-3-small"
    BaseURL    string
    APIKey     string
    Dimensions int    // 1536
}
```

### 新增 QA SSE 响应格式
```
event: retrieval
data: {"sources": [...]}

event: delta
data: {"content": "..."}

event: done
data: {"cypher": "...", "sources": [...]}
```

## 兼容性影响

- `/graph/qa` 端点：当 Accept 为 `text/event-stream` 时使用 SSE，否则保持 JSON 兼容
- QAResponse DTO 扩展（新增 `sources` 字段），向后兼容

## 回滚方案

- 删除 `pkg/rag/` 目录
- 恢复 `service.go` 中 `AskQuestion` 为原始实现
- Neo4j 向量索引不影响现有功能，可保留

## 验证方案

- `go build ./...` 编译通过
- 单元测试覆盖 EmbeddingProvider、RRF 融合、上下文组装
- 集成测试覆盖完整 RAG pipeline
- 前端冒烟测试
