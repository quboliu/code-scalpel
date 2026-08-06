# 命令与工具记录

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | grep neo4j 现有 call 查询 | 复用评估 | GetCallees/Callers 返扁平列表无边 → 需新查询 |
| 2 | Edit analysis.go：GetKeyFlows | 出度选 root + 调用链边查询 | build OK |
| 3 | Edit types.go/neo4j.go：KeyFlows + readableCallName | 证据填充 + 消歧 | OK |
| 4 | Edit mermaid.go：buildCallChainMermaid | 确定性渲染 flowchart TD | OK |
| 5 | Edit profile_compose.go/handlers.go：flowDiagram 注入 | composer flows 节附图 + meta | OK |
| 6 | 新增 callchain_test.go | 单测 | -race 通过 |
| 7 | cypher 预验：root 选择 / edges 计时 | rebuild 前确认 | COUNT{} 有效；1.3s/964 边 |
| 8 | 修正：edges 加 ORDER BY(depth,names) + s.file/d.file 非空 | 确定性 + 去 stdlib 噪音 | callee 变项目函数 |
| 9 | docker compose build worker + recreate generation-worker | 部署 | OK |
| 10 | login + profile rerun（按 project+track 取最新 run）+ 轮询 | 重生成 | succeeded |
| 11 | psql flow_diagram meta + profile-card API 取全文 | 症状级核验 | flowchart TD 在核心运行链路节、31/30、项目函数节点 |

> neo4j 密码容器内自取；profile rerun 新 run id 按 project+track 取最新；25KB+ 产物经 API 读。
