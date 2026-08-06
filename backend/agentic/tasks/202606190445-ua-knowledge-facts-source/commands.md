# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间戳 | 成功，`202606190445` |
| 2 | `git status --short --branch` | 确认主分支与工作区状态 | 成功，仅有两个既有无关脏文件 |
| 3 | `rg "GetProjectGraph\|GraphData\|func \\(c \\*Client\\).*Graph\|MATCH \\(n" -n pkg/graph/neo4j pkg/api/graph` | 初步定位 Neo4j graph 查询与 DTO | 成功 |
| 4 | `multi_agent_v1.spawn_agent` | 并行调研 Neo4j facts 查询设计 | 已启动 explorer `Rawls` |
| 5 | `sed -n ... pkg/graph/neo4j/client.go pkg/graph/neo4j/writer.go` | 阅读 `GetProjectGraph`、节点写入、边默认属性、subgraph 查询 | 成功 |
| 6 | `rg "RelationName\|EDGE_TYPE_\|CALLS\|CFG\|CONTAINS\|DEFINES" -n internal pkg proto` | 核对 IR 边类型与 CFG 命名 | 成功 |
| 7 | `gofmt -w pkg/graph/neo4j/knowledge_facts.go pkg/api/graph/knowledge_graph.go pkg/api/graph/knowledge_graph_test.go && go test ./pkg/api/graph ./pkg/graph/neo4j` | 首轮实现后测试 | 成功 |
| 8 | `multi_agent_v1.wait_agent` | 等待 Rawls 调研结果 | 超时一次，继续主线 |
| 9 | `docker compose -f deployments/docker-compose.yml up -d --build server` | 首轮部署验证 | 成功 |
| 10 | `curl ... /api/v1/projects/.../graph/knowledge | python3 ...` | 首轮真实 API 验证 | 成功，2000 节点、4402 边，稳定 `file:...` ID |
| 11 | `frontend-verify` 浏览器脚本 | 首轮浏览器症状级验证 | 成功，2000 节点、4402 边，warning 0，console error 0 |
| 12 | `multi_agent_v1.close_agent` | 关闭 Rawls 并读取最终调研结果 | 成功；确认应严格使用 `n.id` 并从已选 `nodeIds` 扩边 |
| 13 | `gofmt -w ... && go test ./pkg/api/graph ./pkg/graph/neo4j` | 根据 Rawls 建议收紧查询后重跑测试 | 成功 |
| 14 | `docker compose -f deployments/docker-compose.yml up -d --build server` | 收紧查询后重新部署 server | 成功 |
| 15 | `curl ... /api/v1/projects/.../graph/knowledge | python3 ...` | 收紧查询后真实 API 验证 | 成功，2000 节点、4402 边，前 20 个节点无 `elementId` 形态 ID |
| 16 | `frontend-verify` 浏览器脚本 | 收紧查询后浏览器症状级验证 | 成功，2000 节点、4402 边，warning 0，console error 0 |
