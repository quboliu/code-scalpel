# 现状分析

## LLM 基础设施

已有完整的 LLM 调用链路：

- `pkg/generation/provider.go` — `CompletionProvider` 接口
- `pkg/generation/deepseek.go` — DeepSeek 实现（OpenAI 兼容 API）
- `internal/config/config.go` — DeepSeek 配置（BaseURL、APIKey、Timeout、MaxTokens、Temperature）
- `pkg/generation/orchestrator.go` — 生成编排器
- `pkg/generation/prompt.go` — 模板化 prompt 引擎

当前用于代码生成场景，需要适配为问答场景。

## Neo4j 查询基础设施

- `pkg/graph/neo4j/client.go` — 已有 `ExecuteRead()` 方法（通用只读事务）
- 所有现有查询均为预定义 Cypher，无通用执行入口
- 缺少：Cypher 安全校验、通用查询结果序列化

## 图谱 Schema

Neo4j 中的节点标签和关系类型：

```
节点: Package, Function, Method, Struct, Interface (均有 Entity 超类标签)
关系: CALLS, CONTAINS, DEFINES
属性: project_id, name, qualified_name, file, start_line, end_line, signature, package
```

## 现有 API 结构

- `pkg/api/graph/handler.go` — 已有 6 个图谱 API 端点
- 使用 Gin 框架，JWT 认证中间件
- 统一的 ErrorResponse 格式

## 前端路由

- `/projects/{id}/graph` — 图谱可视化
- `/projects/{id}/graph/catalog` — 实体目录
- 无 Q&A 或查询页面
