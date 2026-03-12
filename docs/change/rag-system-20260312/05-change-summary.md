# 修改说明：RAG 系统

## 改了什么

构建了完整的 GraphRAG + Code RAG 系统，涵盖 4 个阶段：

### Phase 1: Embedding 基础设施
- 新增 `EmbeddingProvider` 接口和 OpenAI 兼容实现
- 新增 `EmbeddingConfig` 配置（provider、model、base_url、api_key、dimensions）
- Neo4j 向量索引创建（`EnsureVectorIndex`）
- 向量写入（`WriteEmbeddings`）
- 实体文本提取（`GetEntityTextsForEmbedding`）

### Phase 2: Hybrid Retrieval Pipeline
- 向量搜索（`VectorSearch`）
- 图邻居扩展（`GetNeighborEntities`）
- RRF 融合排序 + 图距离加权
- `HybridRetriever` 组合 graph + vector 检索

### Phase 3: Context Assembly + Generation
- 源码提取 + 结构化上下文组装（`ContextAssembler`）
- 增强 QA system prompt（代码上下文 + 图谱 schema）
- RAG pipeline 编排（`Pipeline.Answer()`）
- SSE 流式响应支持
- DeepSeek streaming completion

### Phase 4: QA 前端
- 对话式 UI（消息列表 + 流式回答展示）
- 检索来源展示（可折叠面板，含文件链接）
- Cypher 查询展示（可折叠）
- 示例问题快捷按钮
- 保留原有 Cypher 查询控制台

## 为什么这么改

- 当前 QA 仅支持 text-to-Cypher，无法回答语义性问题
- 利用已有 Neo4j 原生向量索引，避免引入新基础设施
- 复用 AST 分析结果做语义分块，保持代码完整性
- RRF 融合是业界标准方案，简单有效

## 改动了哪些文件

### 新增文件
| 文件 | 说明 |
|------|------|
| `pkg/generation/embedding.go` | EmbeddingProvider 接口 + OpenAI 实现 |
| `pkg/rag/types.go` | RAG 类型定义 |
| `pkg/rag/retriever.go` | HybridRetriever |
| `pkg/rag/reranker.go` | RRF 融合 + 图距离加权 |
| `pkg/rag/reranker_test.go` | RRF 单元测试 |
| `pkg/rag/context.go` | 上下文组装 |
| `pkg/rag/pipeline.go` | RAG pipeline 编排 |

### 修改文件
| 文件 | 说明 |
|------|------|
| `internal/config/config.go` | 新增 EmbeddingConfig |
| `pkg/graph/neo4j/client.go` | 向量索引 + 向量搜索 + embedding 写入 + 邻居查询 + 工具函数 |
| `pkg/api/graph/service.go` | AskQuestion 改为 RAG pipeline（含降级兼容） |
| `pkg/api/graph/handler.go` | SSE streaming 支持 |
| `pkg/api/graph/dto.go` | QAResponse 新增 sources 字段 |
| `pkg/api/files/service.go` | 新增 GetContentByProjectID 内部方法 |
| `pkg/generation/deepseek.go` | 新增 CompleteStream 方法 |
| `pkg/api/router.go` | RAG pipeline 依赖注入 |
| `deployments/docker-compose.yml` | 新增 Embedding 环境变量 |
| `web/app/src/lib/api.ts` | 新增 QASource 类型 + SSE qaStream 方法 |
| `web/app/src/app/(dashboard)/projects/[id]/qa/page.tsx` | 对话式 UI + 来源展示 + 示例问题 |

## 配置变更

新增环境变量（均有默认值，不配置时 RAG 自动降级为 Cypher-only）：
- `EMBEDDING_PROVIDER`（默认 openai）
- `EMBEDDING_MODEL`（默认 text-embedding-3-small）
- `EMBEDDING_BASE_URL`（默认 https://api.openai.com/v1）
- `EMBEDDING_API_KEY`（默认为空）
- `EMBEDDING_DIMENSIONS`（默认 1536）

## 接口变更

- `POST /graph/qa` 响应新增 `sources` 字段（`QASource[]`）—— 向后兼容
- `POST /graph/qa` 支持 `Accept: text/event-stream` 头，返回 SSE 流式响应

## 回滚预案

1. 移除 `EMBEDDING_API_KEY` 环境变量即可禁用 RAG，自动降级为原有 Cypher-only 模式
2. 完全回滚：删除 `pkg/rag/` 目录，恢复 git 中的修改文件

## 已知限制

- Embedding 写入尚未集成到分析 pipeline（需要手动触发或后续集成）
- SSE 流式输出当前为"一次性发送全部内容"，尚未实现逐 token 流式（需要 LLM streaming 集成）
- Neo4j 向量索引需要 5.11+ 版本
- 大型项目的 embedding 生成可能需要较长时间和 API 费用
