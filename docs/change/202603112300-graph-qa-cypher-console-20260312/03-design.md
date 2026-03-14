# 方案设计

## 1. 后端：安全 Cypher 执行

### Neo4j Client 新增方法

`pkg/graph/neo4j/client.go`:

```go
func (c *Client) ExecuteCypherQuery(ctx context.Context, projectID, cypher string, maxRows int) ([]string, [][]any, error)
```

- 返回值：列名列表、行数据矩阵、错误
- 安全校验：正则检查禁止 CREATE/DELETE/SET/MERGE/REMOVE/DROP/DETACH 关键字
- 自动注入 `$projectId` 参数
- 行数上限 200

### API 端点

`POST /api/v1/projects/{id}/graph/query`

请求体：
```json
{ "cypher": "MATCH (n:Package) WHERE n.project_id = $projectId RETURN n.name LIMIT 10" }
```

响应体：
```json
{
  "columns": ["n.name"],
  "rows": [["cmd/compile"], ["cmd/link"]],
  "total_rows": 2,
  "cypher": "MATCH (n:Package) ..."
}
```

## 2. 后端：LLM 问答

### API 端点

`POST /api/v1/projects/{id}/qa`

请求体：
```json
{ "question": "Package cmd/compile 有哪些 Struct？" }
```

响应体：
```json
{
  "answer": "cmd/compile 包含 3 个 Struct: Parser, Scanner, ...",
  "cypher": "MATCH (p:Package)-[:CONTAINS]->(s:Struct) ...",
  "columns": ["s.name", "s.qualified_name"],
  "rows": [["Parser", "cmd/compile.Parser"]],
  "total_rows": 3
}
```

### LLM Prompt 设计

System prompt 包含：
1. 图谱 schema 描述（节点类型、关系类型、属性列表）
2. Cypher 生成规则（必须包含 `$projectId`、只读、LIMIT）
3. 输出格式要求：先输出 Cypher（用 ```cypher 代码块），再输出自然语言回答

### 调用流程

1. 接收用户问题
2. 构造 system prompt + user question → 调用 DeepSeek
3. 解析 LLM 输出，提取 Cypher 语句
4. 执行 Cypher 查询
5. 将查询结果 + LLM 原始回答返回前端

## 3. 前端：Q&A 页面

路由：`/projects/{id}/qa`

页面布局分为上下两个区域：

### 上半部分：LLM 智能问答
- 问题输入框 + 发送按钮
- LLM 回答展示区
- 生成的 Cypher 展示（带复制按钮 + "在查询编辑器中打开"按钮）
- 查询结果表格

### 下半部分：Cypher 查询控制台
- Cypher 编辑器（textarea，等宽字体）
- 执行按钮
- 查询结果表格
- 错误提示

## 变更点清单

| 文件 | 变更 |
|------|------|
| `pkg/graph/neo4j/client.go` | 新增 `ExecuteCypherQuery` + Cypher 安全校验 |
| `pkg/api/graph/dto.go` | 新增 Query/QA 请求响应 DTO |
| `pkg/api/graph/service.go` | 新增 `ExecuteQuery` + `AskQuestion` 方法 |
| `pkg/api/graph/handler.go` | 新增 `ExecuteQuery` + `AskQuestion` handler + 路由注册 |
| `web/app/src/lib/api.ts` | 新增 `graph.query` + `graph.qa` API 方法 |
| `web/app/src/app/(dashboard)/projects/[id]/qa/page.tsx` | 新建 Q&A 页面 |
