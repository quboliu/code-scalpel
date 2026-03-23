# 交付总结与闭环

## 文档信息

- Task ID: 202603231600-rag-pipeline-enhancement
- 日期: 2026-03-23

## 变更说明

### 改了什么

按设计方案实施了 8 项变更，增强 RAG 管线的检索质量和可观测性：

1. **Neo4j 全文索引 + 搜索** (`pkg/graph/neo4j/client.go`)
   - 新增 `EnsureFulltextIndex()`: Entity 节点全文索引
   - 新增 `FulltextSearch()`: 全文关键词搜索
   - 新增 `GetParentEntity()`: 获取方法的父结构体

2. **查询理解** (`pkg/rag/retriever.go`)
   - 新增 `QueryAnalysis` 类型和 `analyzeQuery()` 函数
   - 正则提取驼峰、下划线、点号路径、反引号包裹的代码标识符
   - 结构性查询（调用链、依赖）识别

3. **三路检索** (`pkg/rag/retriever.go`)
   - `Retrieve()` 改为三路并行：向量 + 关键词 + 图谱邻居
   - 新增 `RetrievalMetadata` 返回值（各路命中数和耗时）
   - 向量和关键词检索并发执行

4. **三路 RRF 融合** (`pkg/rag/reranker.go`)
   - 新增 `RRFFuse3()` 三路融合函数
   - 关键词精确匹配额外 1.3x 加权
   - 旧 `RRFFuse()` 委托到 `RRFFuse3()` 保持兼容

5. **管线观测数据** (`pkg/rag/types.go` + `pkg/rag/pipeline.go`)
   - 新增 `PipelineMetadata` 和 `PipelineStep` 类型
   - `Pipeline.Answer()` 收集每步真实耗时和命中数
   - `AnswerResult` 新增 `Pipeline` 字段

6. **父上下文注入** (`pkg/rag/context.go`)
   - Method 类型自动查询并注入父结构体源码（最多 30 行）
   - `ContextAssembler` 新增 `neo4jClient` 依赖

7. **API 层传递管线数据** (`pkg/api/graph/`)
   - `QAResponse` 新增 `Pipeline *rag.PipelineMetadata` 字段
   - SSE 新增 `pipeline` 事件（在 `retrieval` 之前发送）
   - 流式和非流式模式均传递管线数据

8. **前端真实管线数据** (`web/app/src/`)
   - 新增 `PipelineStep` 和 `PipelineMetadata` TypeScript 类型
   - `buildExecutionChain()` 优先使用后端真实数据，降级兼容
   - 新增 `keyword` 和 `context` 频道图标
   - 能力指示器更新为向量+关键词+图谱+三路融合+LLM

### 为什么这么改

- 纯向量检索对代码标识符精确查询效果差，需要关键词检索补充
- 前端执行链路是前端拼凑的假数据，需要后端真实观测数据
- 方法脱离结构体上下文后 LLM 难以完整理解
- 双路 RRF 融合信号不足，三路融合提升排序质量

### 改动文件

| 文件 | 变更类型 |
|------|----------|
| `pkg/graph/neo4j/client.go` | 新增 3 个方法 |
| `pkg/rag/types.go` | 新增 2 个类型 |
| `pkg/rag/retriever.go` | 重写（查询理解 + 三路检索） |
| `pkg/rag/reranker.go` | 新增 `RRFFuse3`，重构 `RRFFuse` |
| `pkg/rag/reranker_test.go` | 新增 2 个测试 |
| `pkg/rag/context.go` | 新增父上下文注入 |
| `pkg/rag/pipeline.go` | 新增管线观测数据收集 |
| `pkg/api/graph/dto.go` | QAResponse 新增 Pipeline 字段 |
| `pkg/api/graph/service.go` | 传递管线元数据 |
| `pkg/api/graph/handler.go` | SSE 新增 pipeline 事件 |
| `web/app/src/lib/api.ts` | 新增 Pipeline 类型 |
| `web/app/src/app/(dashboard)/codesets/[id]/qa/page.tsx` | 使用真实管线数据 |

### 配置/接口/数据变更

- Neo4j 新增 `entity_fulltext` 全文索引（需首次调用 `EnsureFulltextIndex()`）
- API 响应新增 `pipeline` 字段（向后兼容，旧客户端忽略新字段）
- SSE 新增 `pipeline` 事件类型（旧客户端忽略未知事件）

### 回滚方案

- Git revert 即可回滚所有代码变更
- `DROP INDEX entity_fulltext` 清除全文索引

## 闭环验收

### 需求完成情况

| # | 验收标准 | 状态 |
|---|----------|------|
| 1 | 用户问标识符查询，关键词检索能直接命中 | ✅ 已实现 FulltextSearch + 查询理解 |
| 2 | 后端返回 pipeline 字段，含每步真实耗时和命中数 | ✅ 已实现 |
| 3 | 前端执行链路显示后端返回的真实数据 | ✅ 已实现（含降级兼容） |
| 4 | 检索到方法时，上下文中自动包含所属结构体 | ✅ 已实现 |
| 5 | 三路检索均有独立命中统计 | ✅ RetrievalMetadata 含各路 hits |
| 6 | `go build ./...` 通过 | ✅ 通过 |
| 7 | `go test ./pkg/rag/...` 通过 | ✅ 通过 |
| 8 | 前端 `npm run build` 通过 | ✅ 通过 |

### 遗留问题

- 无

### 上线建议

- 部署后需调用一次 `EnsureFulltextIndex()` 创建全文索引
- 建议观察关键词检索命中率和管线各步耗时分布

### 后续待办

- 无
