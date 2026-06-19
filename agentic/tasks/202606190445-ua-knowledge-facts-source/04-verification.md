# 04 验证

## 自动化验证

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| 后端 graph 与 Neo4j 包测试 | `go test ./pkg/api/graph ./pkg/graph/neo4j` | 通过 |

测试覆盖：

- 无 Neo4j client 时 `/graph/knowledge` 仍返回 204。
- 项目鉴权仍返回 403。
- UA builder 输出 `kind=knowledge`、过滤 dangling/self-loop、保留 layer/tour。
- `graphResponseFromKnowledgeFacts` 保留稳定 `n.id` 节点 ID 和边端点。

## 部署验证

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| server 重建部署 | `docker compose -f deployments/docker-compose.yml up -d --build server` | 通过，server started |

## API 症状级验证

真实请求：

```text
GET http://127.0.0.1:8080/api/v1/projects/971fb8c1-fad7-4a8a-b181-33132db7f064/graph/knowledge
```

结果摘要：

```json
{
  "kind": "knowledge",
  "nodes": 2000,
  "edges": 4402,
  "layers": 1,
  "tour": 1,
  "firstNodeId": "file:github.com/quboliu/code-scalpel/backend/pkg/agent/abort.go",
  "firstNodeType": "article",
  "firstEdgeType": "builds_on",
  "internalIdLikeInFirst20": []
}
```

说明：

- 输出节点数量来自新 facts source 的 `maxNodes=2000`。
- 首个节点 ID 是稳定 `file:...`，不是 Neo4j `elementId`。
- 前 20 个节点未发现 `elementId` 形态 ID。

## 浏览器症状级验证

使用 `frontend-verify` 打开真实 3000 Cards 页面，点击 `知识`。

结果：

```json
{
  "canvas": { "width": 1140, "height": 801 },
  "renderedNodes": 2000,
  "renderedEdges": 4402,
  "warningCount": 0,
  "firstNode": "cards-knowledge-node-file:github.com/quboliu/code-scalpel/backend/pkg/agent/abort.go"
}
```

`CONSOLE_ERRORS: 0`。
