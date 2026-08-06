# 02 现状分析

## 文档信息

- Task ID: 202607060335-router-v1-mechanical-extraction
- 需求标题: `registerV1Routes` 机械抽取重构
- 日期: 2026-07-06
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `pkg/api/router.go` 的 `Router.Setup` 调用 `r.registerV1Routes(v1)`。
- 关键服务: auth、project、job、observability、graph、files、diagramset、doccollection、doccreation、studio、generation、space、drawchat、agent runtime 等。
- 关键页面: 不涉及前端页面。
- 配置位置: `Router` 持有的 `cfg`、`runtimeConfig`、db、Neo4j、S3、cache。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `pkg/api/router.go` | API v1 服务装配和路由注册 | 是 |
| `pkg/api/agent_runtime_builder.go` | agent runtime 子注册器和依赖结构 | 否 |
| `agentic/tasks/202607060335-router-v1-mechanical-extraction/*` | 仓库流程文档和命令记录 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
Router.Setup
  -> engine.Group("/api/v1")
  -> registerV1Routes
  -> 构造中间件/限流/provider/readmodel
  -> 构造业务服务与回写依赖
  -> 构造 handler
  -> RegisterRoutes / registerAgentRuntime / registerRenderProxyRoutes
```

### 2.2 关键调用说明

- `middleware.Auth`、`OptionalAuth` 和多组 `NewRateLimiter(...).Middleware()` 在函数开头构造。
- `runtimeConfig.Effective` 失败时记录 warn，并回退到 `runtimeconfig.EnvSnapshot(r.cfg)`。
- `graphReadModel` 被 graph service、RAG pipeline 和 agent runtime 复用。
- `llmProvider` 与 `embeddingProvider` 驱动多个条件装配。
- `docCollectionService`、`docCreationService` 和 `diagramSetService` 与 `spaceService` 存在双向依赖，需要保留注入方向。

## 3. 当前实现机制

### 3.1 功能行为

- 为 `/api/v1` 注册鉴权、项目、任务、观测、上传、图谱、文件、绘图、文档、工作室、市场、生成、资产、空间、workspace、agent runtime 和 render proxy 路由。
- 在构造阶段设置后台任务需要的 `Router` 字段。

### 3.2 关键逻辑

- `if llmProvider.Available()` 注入 LLM 到 graph/doc/studio 相关服务。
- `if embeddingProvider.Available() && llmProvider.Available()` 装配 RAG pipeline。
- `if diagramEmbModel == ""` 回退嵌入模型名。
- `if embeddingProvider.Available()` 设置 diagram embedder。
- `if diagramEmbedder != nil` 为 diagram set 注入 embedder。
- `if r.s3Client != nil` 启用 diagram thumbnail store/runner。

### 3.3 已有保护/约束

- runtime AI config 读取失败时 fail-open 到环境配置。
- 没有 S3 时 thumbnail pipeline 不启用。
- collab service 容忍未配置 sidecar，由 endpoint 返回 503。
- agent runtime 和 render proxy 已经是子注册器。

## 4. 已知问题

- `registerV1Routes` 职责过大，构造和注册细节难以局部审查。
- 双向回线散落在构造段中，容易和前向依赖混淆。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- API composition root。

### 5.2 相关接口

- `/api/v1` 下所有现有接口，接口集合不应变化。

### 5.3 相关配置

- JWT、rate limit backend、runtime AI config、graph、generation、MinIO、collab 等配置只被原样读取。

### 5.4 相关表结构 / 存储结构

- 无 schema 变更。

## 6. 上下游影响

### 6.1 上游依赖

- `Router` 构造时注入的 db、cfg、neo4j、s3、cache。

### 6.2 下游影响

- handlers、agent runtime、background tasks 消费构造出的服务。

## 7. 现状结论

- 当前方案是否满足需求: 功能满足，但结构不满足可维护性要求。
- 主要缺口: 需要机械抽取为 infra/services/back references/routes 阶段。
- 后续设计重点: 保持原顺序和原语义，只移动代码。
