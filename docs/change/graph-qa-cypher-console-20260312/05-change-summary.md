# 修改说明

## 改了什么

### 后端

1. **安全 Cypher 执行**（`pkg/graph/neo4j/client.go`）：
   - 新增 `ValidateReadOnlyCypher()` — 正则校验禁止 CREATE/DELETE/SET 等写操作
   - 新增 `ExecuteCypherQuery()` — 在只读事务中执行用户 Cypher，自动注入 `$projectId`，限制 200 行
   - 新增 `serializeCypherValue()` — 将 Neo4j Node/Relationship 等类型序列化为 JSON 安全值
   - 新增 `GetGraphSchema()` — 动态获取项目的图谱 schema（节点标签、关系类型、属性列表）

2. **Q&A 服务**（`pkg/api/graph/service.go`）：
   - Service 新增 `llmProvider`（CompletionProvider）和 `llmModel` 字段
   - `NewService()` 增加可选 `genCfg` 参数，自动创建 DeepSeek 客户端
   - 新增 `ExecuteQuery()` — 执行用户 Cypher 并返回结果
   - 新增 `AskQuestion()` — 获取 schema → 构造 prompt → 调 LLM → 提取 Cypher → 执行 → 返回
   - 新增 `buildQASystemPrompt()` — 包含 schema + Cypher 规则 + 示例的 system prompt

3. **API 端点**（`pkg/api/graph/handler.go`）：
   - `POST /projects/{id}/graph/query` — Cypher 查询
   - `POST /projects/{id}/graph/qa` — LLM 问答

4. **DTO**（`pkg/api/graph/dto.go`）：
   - 新增 `CypherQueryRequest/Response`、`QARequest/Response`

5. **路由注入**（`pkg/api/router.go`）：
   - 传递 `r.cfg.Generation` 给 graph service

### 前端

6. **API 层**（`web/app/src/lib/api.ts`）：
   - 新增 `CypherQueryResponse`、`QAResponse` 接口
   - 新增 `graph.query()`、`graph.qa()` 方法

7. **Q&A 页面**（`web/app/src/app/(dashboard)/projects/[id]/qa/page.tsx`）：
   - 上半部分：LLM 智能问答（问题框 → AI 回答 + Cypher 展示 + 结果表格）
   - 下半部分：Cypher 查询控制台（编辑器 + 执行 + 结果表格）
   - "在控制台打开"按钮将 LLM 生成的 Cypher 复制到编辑器
   - 复制按钮、Ctrl+Enter 执行、加载状态、错误展示

8. **项目详情页入口**（`projects/[id]/page.tsx`）：
   - 新增"智能问答 & 查询"卡片入口

## 为什么这么改

- 用户需要通过自然语言探索知识图谱，LLM 生成 Cypher 是最直接的方式
- 同时暴露原始 Cypher 查询入口满足高级用户需求
- 复用现有 DeepSeek provider，零新增基础设施

## 接口变更

新增两个 POST 端点，不影响现有 API。

## 回滚预案

风险低。全部为新增功能，不修改现有代码路径。删除新增文件即可回滚。

## 已知限制

- LLM 生成的 Cypher 偶尔可能语法错误，此时显示执行错误提示
- Q&A 不支持多轮对话（每次独立问答）
- 查询结果限制 200 行
