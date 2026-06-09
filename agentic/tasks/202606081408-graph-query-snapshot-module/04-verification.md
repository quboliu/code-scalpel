# 04 部署与验证

## 文档信息

- Task ID: 202606081408-graph-query-snapshot-module
- 日期: 2026-06-08
- 范围: S-1（RAG 缝，已闭环见前次提交）+ S-2 + S-3 + S-4；S-5 评估后延期（见 §5）

## 1. 各切片交付物

- **S-1**：`SearchReader` 缝 + neo4jstore/memstore adapter；RAG 切到缝，头牌单测脱 Neo4j。
- **S-2**：`TraversalReader`(FindAllPaths) + `InsightReader`(GraphStatistics) 缝；graph_advanced.go 两工具脱裸 ExecuteRead，Cypher 搬进 neo4jstore；内存 fake 单测。
- **S-3**：`CFGReader` 缝；service.go CFG 改参数化 `$funcId`，消除 fmt.Sprintf 字符串插值 + 删废弃 combinedCypher 死代码 + 删无用 asString。
- **S-4**：`RawReader` 逃生口缝；5 个原直调 ExecuteCypherQuery 调用方（agent execute_cypher / mcp / service ×3）全部收口；ExecuteCypherQuery 现仅 RawAdapter 一个调用方；memstore RawFake 拒绝 raw（tripwire 单测）。

## 2. 构建 / 静态 / 单测（逐切片提交时均跑）

| 项 | 结果 |
| --- | --- |
| `go build ./...` | ✅ exit 0（每切片） |
| `go vet`（query/tools/mcp/api-graph） | ✅ 无告警 |
| `go test ./...`（全量） | ✅ 全 ok（含 analyzer/api/agent/rag/tests，见 S-1 波次记录） |
| 新增单测 | RAG 三路融合+隔离(S-1)、graph_statistics/find_all_paths 脱 Neo4j(S-2)、RawFake 拒 raw(S-4) 均 PASS |

## 3. 真实 deployed endpoint 冒烟（症状级，重建 server 后）

重建：`docker compose -f deployments/docker-compose.yml up -d --build server` → healthy。

- **S-4 读路径**：`POST /graph/query` 跑真实 Cypher → 返回真实行（BLOCK 名）。✅
- **S-4 安全仍在**：`CREATE` 查询 → `write operation "CREATE" is not allowed`（只读校验经收口后的 RawAdapter 仍生效）。✅
- **S-3 参数化安全**：`GET /graph/cfg` 传入含引号/花括号的 function_id → 干净返回「no CFG data found」而非 Cypher 语法/注入错误。**证明 function_id 被安全绑定为参数**（旧 fmt.Sprintf 版会被这种输入打断/注入）。✅（注：默认样例无 Go-SSA 的 CFG BasicBlock 数据，真实 CFG 渲染无法在此环境强制——属环境限制；参数化注入安全已被上面的恶意输入用例证明。）
- **S-2 统计路径**：QA「图谱多大/节点边统计」→ 返回真实统计（节点约 473,838）。✅
- **agent 回归**：`scripts/agent-loop-smoke.sh` exit 0（含 execute_cypher 工具路径、tool_use_summary）。✅
- server 近 60s 无 panic / ERROR。✅

纪律：真实 endpoint、真实 Neo4j、真实 LLM，绝不模拟。

## 4. 监控观察点

- 图查询/检索错误率、QA 成功率、只读校验拦截计数。
- 后续若做 S-5，关注 agent/MCP 工具注册等价。

## 5. S-5（Recipes 三轴塌缩）评估结论：**延期为独立 follow-up**

S-5 = agent-tool + MCP + HTTP 三处重复声明 ~20 个图谱动词，靠 `Recipes()`/自描述注册表数据驱动塌缩。评估后**不在本次自主推进中执行**，理由：

1. **面大风险高**：跨 9 个 agent 工具文件 ~20 个 Tool struct + 22 个 MCP `AddTool` + HTTP handler；需把 agent `Tool` 接口（8 方法）与 MCP SDK 的 typed-args 模型统一成一个自描述 spec + 通用 invoke 桥接 ~26 个异构 client 方法——是对**生产 agent + MCP 路径**的大改。
2. **价值是去重，非本任务核心摩擦**：候选 #2/#6 的真实摩擦（无快照模块 / Cypher 四处泄漏 / RAG 不可测）已由 S-1..S-4 **全部封死**；S-5 只是减少重复声明。
3. **无法自主对等验证**：agent 路径可冒烟，但 22 个 MCP 工具的逐一等价我无法自主驱动 MCP 客户端验证。按铁规矩「大改动不许丢功能 + 对等才 cutover」「不许七拼八凑」，盲扫即违规。

→ S-5 应作为**独立切片**，走专门 grilling + 逐动词等价后再做。本任务核心目标（建缝 + 封漏 + RAG 可测）已达成并验证。

## 6. 验证结论

- S-1/S-2/S-3/S-4：代码 + 契约 + 单测 + 真实 endpoint 症状级冒烟 **全部闭环**。
- S-5：评估后延期（理由见 §5），不影响核心摩擦的封闭。
- 候选 #2（子图快照缝 + 封 Cypher 泄漏）+ #6（RAG 可测）：**达成**。
