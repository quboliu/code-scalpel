# 需求分析

## 文档信息

- Task ID: 202603231600-rag-pipeline-enhancement
- 日期: 2026-03-23
- 级别: A 级（多文件后端核心管线改造 + 前端联动）

## 需求背景

当前 RAG 管线基本功能已实现（向量检索 + 图谱邻居扩展 + RRF + DeepSeek LLM），但对比业界最优做法存在明显差距。前端声称的"文档检索""重排优化"在后端没有对应实现，管线观测数据也未传递给前端。

## 目标

### 后端改进

1. **新增全文关键词检索（BM25 等效）** — 通过 Neo4j fulltext index 实现，对代码标识符精确匹配至关重要
2. **查询理解层** — 从用户问题中提取代码标识符/符号，用于关键词检索路径
3. **管线观测数据** — 后端返回每个管线步骤的真实元数据（耗时、命中数、置信度）
4. **父上下文注入** — 检索到方法时，自动包含所属结构体定义
5. **改进三路融合** — 向量 + 关键词 + 图谱邻居三路 RRF

### 前端改进

6. **真实执行链路** — 前端显示后端返回的真实管线数据，不再前端拼凑

## 非目标

- 不引入外部重排模型（Cohere/Voyage），当前阶段用 RRF + 信号增强
- 不修改嵌入模型（保持 text-embedding-3-small，后续可独立升级）
- 不修改 LLM 提供者（保持 DeepSeek）

## 影响范围

### 后端
- `pkg/rag/types.go` — 新增管线元数据类型
- `pkg/rag/retriever.go` — 新增关键词检索路径 + 查询理解
- `pkg/rag/reranker.go` — 三路 RRF 融合
- `pkg/rag/pipeline.go` — 管线增加观测数据收集
- `pkg/rag/context.go` — 父上下文注入
- `pkg/graph/neo4j/client.go` — 新增 fulltext index + search 方法
- `pkg/api/graph/service.go` — 传递管线元数据
- `pkg/api/graph/handler.go` — SSE 新增 pipeline 事件

### 前端
- `web/app/src/app/(dashboard)/codesets/[id]/qa/page.tsx` — 使用后端真实管线数据
- `web/app/src/lib/api.ts` — 更新 QAResponse 类型

## 验收标准

1. 用户问"getUserById 在哪定义的"，关键词检索能直接命中（以前纯向量可能找不到）
2. 后端返回 `pipeline_metadata` 字段，含每步真实耗时和命中数
3. 前端执行链路显示后端返回的真实数据
4. 检索到方法时，上下文中自动包含所属结构体
5. 三路检索（向量 + 关键词 + 图谱）均有独立命中统计
6. `go build ./...` 和 `go test ./pkg/rag/...` 通过
7. 前端 `npm run build` 通过
