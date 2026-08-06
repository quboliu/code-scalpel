# 现状分析

## 文档信息

- Task ID: 202603231600-rag-pipeline-enhancement
- 日期: 2026-03-23

## 当前管线数据流

```
用户问题
  → HybridRetriever.Retrieve()
    → embeddingProvider.Embed(question)         // 生成查询向量
    → neo4jClient.VectorSearch(vector, topK=10) // 向量检索
    → neo4jClient.GetNeighborEntities(top5)     // 1-hop 邻居扩展
    → RRFFuse(vectorResults, graphResults)       // 双路 RRF 融合
  → neo4jClient.GetGraphSchema()                 // 获取图谱 schema
  → assembler.Assemble(results, schema)          // 代码上下文装配
    → filesService.GetContentByProjectID()       // 获取源码片段
  → llmProvider.Complete(systemPrompt, question)  // LLM 生成回答
  → extractCypherFromContent(answer)             // 提取 Cypher
  → return {Answer, Cypher, Sources}             // 返回结果
```

## 各组件现状

### retriever.go (104 行)
- 仅两路检索: 向量 + 图谱邻居
- 向量检索 topK=10，取 top5 做邻居扩展
- 图谱邻居基础分 0.5，无实际元数据
- **缺失**: 关键词/全文检索路径

### reranker.go (76 行)
- RRF k=60，双路融合
- 图谱距离加权: 1-hop 1.5x, 2-hop 1.2x
- **缺失**: 三路融合、额外排序信号

### pipeline.go (173 行)
- 完整管线: 检索 → schema → 装配 → 生成 → 提取 Cypher
- **缺失**: 管线观测数据（各步耗时、命中数等）

### context.go (138 行)
- 从文件服务获取源码片段，最多 60 行/实体
- 12000 token 上限
- **缺失**: 父上下文注入（方法 → 所属结构体）

### types.go (83 行)
- RetrievalSource 仅含基础字段
- **缺失**: 管线元数据类型定义

### neo4j/client.go 相关方法
- `EnsureVectorIndex()`: cosine 向量索引
- `VectorSearch()`: `db.index.vector.queryNodes()`
- `GetNeighborEntities()`: 1-hop 无向关系
- `GetEntityTextsForEmbedding()`: Function/Method/Struct/Interface/Package
- **缺失**: fulltext index + search 方法

### API 层 (service.go + handler.go)
- QAResponse 包含: Answer, Cypher, Sources, Columns, Rows
- SSE: delta → retrieval → done
- **缺失**: pipeline_metadata 字段和事件

## 关键缺口汇总

| 缺口 | 影响 | 优先级 |
|------|------|--------|
| 无关键词检索 | 精确标识符查询失败 | P0 |
| 无管线观测 | 前端无法展示真实链路 | P0 |
| 无父上下文 | 方法脱离结构体上下文 | P1 |
| 无查询理解 | 所有查询走同一路径 | P1 |
| 双路 vs 三路 RRF | 融合质量受限 | P1 |
