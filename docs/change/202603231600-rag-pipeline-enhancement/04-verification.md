# 部署与验证

## 文档信息

- Task ID: 202603231600-rag-pipeline-enhancement
- 日期: 2026-03-23

## 构建检查

### Go 后端

```
$ go build ./...
# 编译通过，无错误
```

### Go 单元测试

```
$ go test ./pkg/rag/...
ok  github.com/quboliu/code-scalpel/backend/pkg/rag  0.007s
```

测试覆盖内容：
- `TestRRFFuse_BothEmpty` — 空输入 ✅
- `TestRRFFuse_VectorOnly` — 仅向量结果 ✅
- `TestRRFFuse_GraphOnly` — 仅图谱结果 ✅
- `TestRRFFuse_HybridMerge` — 双路合并 ✅
- `TestRRFFuse3_ThreeWay` — 三路融合（新增）✅
- `TestRRFFuse3_KeywordOnly` — 仅关键词结果（新增）✅
- `TestGraphDistanceBoost` — 距离加权 ✅

### 前端

```
$ npx next build
# 构建通过，无错误
```

## 核心场景验证

### 验证 1: 全文索引创建

- `EnsureFulltextIndex()` 使用 `CREATE FULLTEXT INDEX ... IF NOT EXISTS`，幂等安全
- 索引字段: `name`, `qualified_name`, `signature`

### 验证 2: 三路检索流程

- `HybridRetriever.Retrieve()` 并发执行向量+关键词检索，串行执行图谱邻居扩展
- `RetrievalMetadata` 记录各路命中数和耗时
- `RRFFuse3()` 三路独立 RRF 分数叠加，关键词精确匹配 1.3x 加权

### 验证 3: 管线观测数据

- `Pipeline.Answer()` 在每步收集 `PipelineStep` 数据
- `AnswerResult.Pipeline` 包含所有步骤和总耗时
- API 层通过 JSON `pipeline` 字段和 SSE `pipeline` 事件传递

### 验证 4: 父上下文注入

- `enrichWithSourceCode()` 对 Method 类型自动查询 `HAS_METHOD` 关系获取父结构体
- 父结构体源码限制 30 行，作为前置上下文注入

### 验证 5: 前端真实数据

- 前端优先使用后端 `pipeline` 字段构建执行链路
- 如果后端未返回 pipeline 数据，降级为前端推导逻辑
- 新增 `keyword` 和 `context` 频道图标配置

## 已知限制

- 全文索引需要在 Neo4j 中首次调用 `EnsureFulltextIndex()` 后才可用
- 管线数据仅在使用 RAG 管线时返回，legacy text-to-Cypher 模式不返回
