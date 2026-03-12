# 需求分析：RAG 系统

## 需求背景

当前项目（Code Scalpel）的 QA 端点仅支持 text-to-Cypher（将自然语言转为 Cypher 查询），只能回答结构性问题（如"哪些函数调用了 X"），无法回答语义性问题（如"这段代码的设计意图是什么""如何实现某个功能"）。需要构建 GraphRAG + Code RAG 系统，让用户能用自然语言深度理解代码库。

## 目标

- 新增 Embedding 基础设施（EmbeddingProvider 接口 + OpenAI 实现）
- 实现语义感知的代码分块策略（基于 AST 分析结果）
- 利用 Neo4j 原生向量索引存储和检索 embedding
- 构建 Hybrid Retrieval Pipeline（Graph + Vector 融合检索）
- 实现 RRF 融合排序 + 图距离加权
- 重构 QA 端点为完整 RAG pipeline
- 支持 SSE 流式输出
- 新建 QA 前端对话页面

## 非目标

- 不引入额外向量数据库（复用 Neo4j）
- 不替换现有 LLM provider（保持 DeepSeek，但支持扩展）
- 不涉及用户权限变更

## 输入输出

- 输入：用户自然语言问题
- 输出：基于代码知识图谱 + 语义检索的结构化回答，包含代码引用、Cypher 查询、检索证据

## 影响范围

- `pkg/generation/`：新增 EmbeddingProvider
- `internal/config/`：新增 Embedding 配置
- `pkg/graph/neo4j/`：向量索引 + 向量搜索 + embedding 写入
- `pkg/rag/`：新增 RAG pipeline
- `pkg/api/graph/`：改造 QA 端点支持 RAG + SSE
- `web/app/src/`：新增 QA 对话页面

## 约束条件

- 不引入新的外部基础设施（向量数据库）
- Neo4j 版本需支持原生向量索引（5.11+）
- Embedding API 调用需支持批量和速率限制

## 风险点

- Embedding API 成本（大型项目可能有数万实体）
- Neo4j 向量索引性能
- 源码 ZIP 读取延迟
- LLM 幻觉

## 验收标准

1. `go build ./...` 编译通过
2. EmbeddingProvider 接口可正常调用
3. Neo4j 向量索引创建成功
4. `/graph/qa` 端点支持语义问题并返回相关代码片段
5. 前端 QA 页面可正常对话并展示流式输出
