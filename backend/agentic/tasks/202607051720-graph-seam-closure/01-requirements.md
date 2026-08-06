# 01 需求分析

- **task-id**：202607051720-graph-seam-closure
- **级别**：A（多文件重构，行为保持）
- **来源**：架构评审债务 **D5**、一步到位项 **A9**（为图存储分片路由层铺 seam——Phase 1 已决路线）。

## 背景（取证修正了评审假设）

评审原判「neo4j.Client 3083 行具体类型无接口」。消费面盘点（Explore，2026-07-05）证实：**读 seam 已建好**（`pkg/graph/query` 20 个 reader 接口 + `neo4jstore` 24 个 adapter + `readmodel.Model` facade），**worker 写 seam 已建好**（自定义窄 `graphClient`/`scopedGraphClient`）。真正的裂缝是 5 类绕过 seam 直持 `*neo4j.Client` 的消费者：

1. `pkg/mcp/server`——直调 21 个读方法 + RawAdapter（最大读裂缝，方法集与既有 reader 几乎一一对应）；
2. `pkg/generation/embedder` + `pkg/artifact.Neo4jEmbeddingGraph`——写向量三方法（EnsureVectorIndex/GetEntityTextsForEmbedding/WriteEmbeddings）；
3. `pkg/artifact.Neo4jProjectStructureLoader`——8 个读方法，其中 3 个（GetKeyFlows/GetTypeRelations/GetInterfaceSurface）**没有对应 reader**；
4. `pkg/lexicon` / `tests/graphtest` / `scripts/migrate_v1.1_vocab.go`——只要裸 `ExecuteRead/ExecuteWrite` 事务逃生口；
5. `LayoutPrecomputer`（neo4j 包内混读写）——同包持有，非跨包裂缝。

## 目标

未来分片路由层只需实现「reader 集合 + worker 写接口 + 向量写接口 + 事务逃生口」即可整体替换 Client——本任务把全部跨包消费者切到该接口面：

1. MCP 切 `readmodel.Model`（消灭 21 个直调）；
2. 新窄接口 `EmbeddingStore`（消费者侧定义），embedder 与 artifact 切换；
3. 补 3 个缺失 reader（query 接口 + neo4jstore adapter + readmodel 注册），artifact 结构 loader 切换；
4. lexicon / graphtest / migrate 脚本改依赖本地 `Transactor` 窄接口（ExecuteRead/ExecuteWrite）；
5. LayoutPrecomputer 维持同包具体类型（composition root 同理），在包注释声明其地位。

## 非目标

- 不做 75 方法的「大 Client 接口」（角色接口才是本仓既有范式）；
- 不动 cmd/ 入口持具体 Client（composition root 持具体类型是正确的）；
- 不实现分片路由本身（Phase 1）。

## 验收标准

1. 跨包 `*neo4j.Client` 类型引用只剩：cmd/ 入口、`pkg/api/router.go`（composition root）、`readmodel.NewNeo4j`、`neo4jstore` adapter 包、同包 LayoutPrecomputer——用 grep 清单核对；
2. 行为保持：`go build ./...` + 全部相关包测试绿；MCP 工具面功能不变（无独立测试则以编译 + 既有 e2e 冒烟为准）；
3. 部署后主栈健康、图谱查询页与 MCP stdio 可用性冒烟。

## 约束与风险

- MCP handler 改造要做 reader 方法名/返回形状映射（GetCallers→CallGraphReader().Callers 等），是最大回归面——codex 实施后 Claude 重点 review 形状映射，haiku 对账二审；
- 3 个新 reader 属 seam 扩面，接口签名 Claude 定稿。
