# 04 验证

## 一、单元 + 构建（已完成）

- `callchain_test.go`：`buildCallChainMermaid`（基础渲染 / 去重 + 自环过滤 / 边上界 + Truncated / 无边 fail-open）、`readableCallName`（方法 `(Recv).Method`、函数 `pkg.Func`、空回退）。
- `go build ./...` OK、`go vet` OK、`go test ./pkg/artifact/ ./pkg/graph/neo4j/ -race` 通过（含既有 orchestrator 分章节测试，未破）。

## 二、Cypher 预验（rebuild 前 live 确认，省返工）

- root 选择（出度 top）：`COUNT { (r)-[:CALLS]->() }` 语法有效；dogfood top = `(JdtAnalyzer).Analyze`(2063) / `(RustAnalyzerAnalyzer).Analyze`(2044)。
- edges 查询（depth 2, limit 30）：1.3s（高扇出 root，964 distinct edges），有界可接受。
- **确定性**：原查询无 ORDER BY → 非确定性 30 边；改为按调用深度+名称排序后再 LIMIT，root 近端边优先、可复现。
- **项目内过滤**：高扇出 root 直调大量 stdlib（Abs/Background/BoringCrypto…）。加 `s.file/d.file 非空` 过滤（外部/stdlib 实体 no-file）→ callee 变项目函数（Initialize/NewClient/buildJdtCommand/fetchOutgoingCalls…），流程图聚焦项目本体。

## 三、症状级 live 验证（已完成）

部署：rebuild worker → recreate generation-worker。重生成 dogfood profile → 新 run succeeded。

### flow_diagram meta（本切片新增）

`{"root":"(JdtAnalyzer).Analyze","injected":true,"node_count":31,"edge_count":30,"truncated":false,"source":"knowledge_graph_deterministic"}`。

### 产物（profile-card API 取 26KB 全文）

- 8 节齐；**2 张 mermaid**：`flowchart LR` 在「架构总览」（切片1 包图）、`flowchart TD` 在「核心运行链路与关键入口」（切片4 调用链图）—— 各归其位。
- 流程图节点为**真实项目函数**、消歧标签：`(JdtAnalyzer).Analyze → (Client).Initialize / lsp.NewClient / (Client).Notify / (Client).Request / (Client).Shutdown / javajdt.buildJdtCommand / javajdt.countEdgesByType …` —— 即 JdtAnalyzer.Analyze 的真实执行链路（初始化 client → 收发请求 → 构命令 → 计数 → 关闭），基于真实 CALLS 边、确定性、项目内。
- 无 /tmp 泄漏；caption「知识图谱调用链确定性生成」在位。

## 四、结论

「核心运行链路」节现含**确定性关键流程图**（函数级 CALLS 链路，项目内、root 近端优先、有界）。对标 zread/codewiki 的流程图，但基于真实调用边、不幻觉。退化项目（无 ≥3 出度函数或无 call 链）fail-open 跳过。
