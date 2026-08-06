# 现状分析：RAG 系统

## 当前功能实现位置

### LLM 集成
- `pkg/generation/provider.go`：`CompletionProvider` 接口（`Name()`, `Available()`, `Complete()`）
- `pkg/generation/deepseek.go`：DeepSeek Chat API 客户端，仅支持同步非流式调用
- 无 Embedding 能力

### QA 端点
- `pkg/api/graph/handler.go`：`AskQuestion()` HTTP handler（POST `/graph/qa`）
- `pkg/api/graph/service.go`：`AskQuestion()` 业务逻辑
  - 获取图谱 schema → 构建 system prompt → LLM 生成 Cypher → 提取 Cypher → 执行查询 → 返回结果
  - 纯 text-to-Cypher，无语义检索
- `pkg/api/graph/dto.go`：`QARequest`/`QAResponse` 类型定义

### Neo4j 图谱
- `pkg/graph/neo4j/client.go`：图查询客户端，包含 `EnsureIndexes()` 方法
- `pkg/graph/neo4j/writer.go`：IR 写入 Neo4j，3 阶段（清除→节点→边）
- 已有索引：`idx_entity_project_id`、各类型 project 索引
- 无向量索引

### 配置
- `internal/config/config.go`：`GenerationConfig` 仅包含 DeepSeek 配置
- 无 Embedding 相关配置

### 源码访问
- `pkg/api/files/service.go`：ZIP 文件读取、缓存（TTL 2 分钟）
- `pkg/generation/evidence.go`：从 ZIP 中提取代码片段的逻辑（可复用）

### 前端
- `web/app/src/lib/api.ts`：`api.graph.qa()` 方法（同步 POST）
- 无 QA 专用页面（可能在 graph 页面内嵌）

## 关键代码路径

1. 用户提问 → `handler.AskQuestion()` → `service.AskQuestion()`
2. → `neo4jClient.GetGraphSchema()` 获取 schema
3. → `buildQASystemPrompt(schema)` 构建提示词
4. → `llmProvider.Complete()` 调用 DeepSeek
5. → `extractCypherFromResponse()` 提取 Cypher
6. → `neo4jClient.ExecuteCypherQuery()` 执行查询
7. → 返回 `QAResponse`

## 数据流/调用链

- 分析 pipeline：Analyzer → IR → `writer.WriteIR()` → Neo4j 节点+边
- QA pipeline：用户问题 → LLM → Cypher → Neo4j → 表格结果
- 缺失环节：无 embedding 生成、无向量检索、无上下文组装

## 已知问题

- QA 仅能回答结构性问题，无法理解代码语义
- 无流式输出，90s 超时可能不够
- System prompt 中的 schema 信息不够丰富

## 可能受影响的上下游

- `pkg/api/router.go`：需注入新服务依赖
- `deployments/docker-compose.yml`：可能需要新增环境变量
- 前端 `api.ts`：需新增 SSE 调用方法
