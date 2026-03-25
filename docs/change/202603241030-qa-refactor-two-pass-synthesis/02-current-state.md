# 现状分析

## 当前数据流

```
用户提问
  ↓
RAG 三路检索（向量 + 关键词 + 图谱邻居）
  ↓
上下文装配（代码片段 + Schema）
  ↓
LLM 生成回答（此时还没执行 Cypher）
  ↓
从回答中提取 Cypher 代码块
  ↓
执行 Cypher，返回原始 rows/columns
  ↓
前端展示：回答文本 + 原始表格
```

## 核心问题

1. **pipeline.go:125-133**: LLM Complete 在 Cypher 执行之前，所以 LLM 永远看不到查询结果
2. **service.go:922-935**: Cypher 执行在 askQuestionRAG 最后，结果只填充到 resp.Rows，不会回传给 LLM
3. **api.ts:1007-1011**: `qa()` 只发 `{ question }`，不发 history
4. **page.tsx:498**: `api.graph.qa(projectId, text)` 不传历史消息
5. **pipeline.go:207-225**: system prompt 只告诉 LLM 生成 Cypher，没有要求解释查询结果

## 关键文件

| 文件 | 职责 |
|------|------|
| `pkg/rag/pipeline.go` | RAG 编排 |
| `pkg/api/graph/service.go:880-1121` | QA 服务层 |
| `pkg/api/graph/handler.go:297-397` | QA HTTP handler |
| `pkg/api/graph/dto.go:174-202` | QA 请求/响应 DTO |
| `web/app/src/lib/api.ts:1007-1026` | 前端 API 客户端 |
| `web/app/src/app/(dashboard)/codesets/[id]/qa/page.tsx` | 前端 QA 页面 |
