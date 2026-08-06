# 03 方案设计 —— 关键流程调用链图

## 数据层（pkg/graph/neo4j/analysis.go）

新增 `GetKeyFlows(ctx, projectID string, numFlows, maxDepth, maxEdges int) ([]KeyFlowData, error)`：
1. 选 root：`(r:Function|Method)` 按 `COUNT{ (r)-[:CALLS]->() }`（出度）降序取 top-numFlows（fanout ≥ 3）。
2. 每 root：`MATCH p=(root)-[:CALLS*1..maxDepth]->(c)`，`UNWIND` 相邻节点取边，`DISTINCT` 去重，`LIMIT maxEdges`。
返回 `[]KeyFlowData{ RootName, RootQN, Edges []FlowEdgeData{CallerName,CallerQN,CalleeName,CalleeQN} }`。只读、有界。

## 证据层（pkg/artifact）

- `types.go`：`ProjectEvidence.KeyFlows []FlowEvidence`；`FlowEvidence{ Root string; Edges []FlowEdgeEvidence{Caller,Callee string} }`（artifact 层不依赖 neo4j 类型）。
- `neo4j.go LoadProjectEvidence`：调 `GetKeyFlows(pid, 2, 2, 30)`，名用短名（去包/受体噪音由 shortName），填 `evidence.KeyFlows`；neo4j client nil 或无流则空（fail-open）。

## 渲染层（pkg/artifact/mermaid.go）

新增 `buildCallChainMermaid(flow FlowEvidence, opts) (mermaidResult, bool)`：边→`flowchart TD`，节点=函数短名、ID 消毒 fN、去重/上界/无边 fail-open。复用切片1 的 `mermaidQuote`/`shortPackageName` 思路（函数名一般无需截，但同样消毒）。

## 装配层（pkg/artifact/profile_compose.go + handlers.go）

- `profileInput.flowDiagram string`（"" 表示无）。
- `handlers.go`：由 `evidence.KeyFlows` 渲染首个非空 flow（或拼 1-2 个）成 `flowDiagram`，传入 composer；meta 加 `flow_diagram{injected,flows,edges}`。
- composer：flows 节 `needsFlowDiagram` → 正文后**确定性附流程图** + caption「下图由知识图谱调用链确定性生成」；prompt 告知「本节后自动附调用链图，勿自绘」。

## 兼容/回滚/验证

- 纯增量、fail-open；无 schema/前端变更；rebuild worker + 重生成即生效（无需 reseed）。
- 回滚 = 去 flows 节附图 + GetKeyFlows 调用。
- 单测：buildCallChainMermaid（边/去重/上界/空）；live：dogfood flows 节出确定性 flowchart。
