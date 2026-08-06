# 01 需求分析：native CodeGraph 专属 Code Display Projection 读模型（S-1 后端）

## 任务

- Task ID: 202606201505-native-codegraph-projection
- 级别: **P**（公共读模型 / 取数接口 / 缓存语义变更）
- 切片: **S-1 后端**（reader + Cypher + 采样 + 诊断 + dependency 聚合 + 基建分层 + builder 增强 + 缓存）
- 关联: UA Cards 全量对标（202606192243）native 质量对账主线；02/03 已收口定案，本文件补 S-1 需求口径

## 背景

Cards 的 code 结构视图（`/graph/code`）一直复用 KnowledgeGraph 的取数 `getCardsUaKnowledgeBaseGraph`。
该取数的 Cypher 带 `ORDER BY typeOrder ASC LIMIT 2000` 的类型偏置：类型定义排在函数/方法之前，2000
上限在排到 Function 前就被 Struct/Interface/NamedType/TypeAlias 填满，导致 native 结构图只剩
类型骨架 —— 实测 36 函数、0 方法、0 CALLS（GeoJSON 路对照 1629 函数、2283 方法、1597 CALLS）。
用户"看不出谁调用谁"。详细根因见 `02-current-state.md`。

## 目标

1. 给 code 视图一条**专属、有预算的 Code Display Projection 读模型**，不再复用知识取数（直击根因）。
2. 取 **anchored 内部符号（有 file/start_line）+ 行为关系**，去掉 typeOrder 类型偏置 —— 函数/方法与类型平权。
3. **IMPORTS 不当 symbol relation**，聚合成 package→package 依赖。
4. 有明确**预算 + 截断诊断**：超预算时响应显式标注采样（budget/totals/truncated/selectionReason），v1 绝不自称"完整结构图"。
5. 顺带质量项：家族色相（复用地图 `pkgColors`）+ 真实结构度量（替代恒 0 spread）。
6. 缓存（response cache + singleflight + ETag/gzip），对齐 map GeoJSON 缓存纪律。
7. 三视图基建分层：共享 auth/version/cache/DTO-base/HTTP-helper；各自拥有 Cypher/节点集/边集/预算/诊断。

## 非目标

- **不**改 KnowledgeGraph（`knowledge_graph.go` / `knowledge_facts.go`）与 DomainGraph（`domain_graph.go`）的取数语义 —— KnowledgeGraph 必须无回归。
- **不**做 lazy-load（scope=package/neighborhood/path）：v1 = project-level bounded projection，协议为其预留扩展位。
- **不**做前端（S-2）：adapter / buildUaCardsModel / 诊断呈现 / dependencyEdge 消费是独立切片。
- **不**部署 / 重分析 / live 验收（S-3 主持）。

## 用户故事

- 作为开发者，我在 Cards code 视图要能看到**函数与方法节点**和它们之间的 **CALLS/RETURNS/IMPLEMENTS/EMBEDS** 关系，而不只是类型骨架，从而看清"谁调用谁"。
- 作为开发者，当项目超大被采样时，我要被**如实告知**这是采样视图（truncated + budget + 每节点 selectionReason），不被一张"看似完整其实残缺"的图误导。
- 作为前端工程师（S-2），我要一份**精确、加性扩展**的响应合同（dependencyEdges + diagnostics + codeMeta 新字段），既有 Nodes/Edges/Layers/Tour 不变。

## 输入 / 输出

- 输入：`GET /api/v1/projects/:id/graph/code`（鉴权同既有；project owner/public）。
- 输出：`CardsUaCodeGraphResponse`（JSON）——
  - 既有：`version/kind/project/nodes/edges/layers/tour`（形状不变，加性扩展 codeMeta 字段）。
  - 新增：`dependencyEdges`（package→package，前端按 `kind:'dependencyEdge'` 消费）、`diagnostics`（budget/truncated/totals）。
  - HTTP：`ETag` + `Cache-Control: private, must-revalidate` + `Vary: Accept-Encoding` + 可选 gzip；命中 `If-None-Match` 返 304。
  - 不可用（无 neo4j / producer 未就绪）→ 204；未授权 → 403；项目不存在 → 404。

## 影响范围

- 后端 `pkg/graph/neo4j`：新增 `code_display_projection.go`（reader + Cypher + 纯采样/聚合函数）。
- 后端 `pkg/api/graph`：`code_graph.go`（service 改用新 reader + cache + ETag/gzip；handler 改 bytes 输出）、`code_graph_builder.go`（消费投影 + 色/度量/依赖/诊断）、`code_graph_types.go`（DTO 扩展）、`service.go`（codeGraph cache + singleflight）。
- KnowledgeGraph / DomainGraph：**零改动**（取数仍走 `getCardsUaKnowledgeBaseGraph`）。

## 约束

- 直击根因、不丢功能、不破坏 Knowledge/Domain、不硬编码、generated/vendor 打诊断不偷删。
- fail-closed：投影任一 Neo4j 读失败即返错（不静默降级吞掉 CALLS/方法 —— 那正是要修的 bug）。
- 确定性：节点/边/依赖/采样排序全确定，缓存可复用。
- 验证只到 build/test/lint（不部署）；live 对账（native vs GeoJSON 的 Function/CALLS/dependency/color/truncated）= S-3 主持。

## 风险

- 新 Cypher 在超大项目的性能；displayDegree 内存算开销 → 用 response cache + singleflight + ETag 抵消，全量读对齐已有 map 路。
- 缓存一致性：cache key 含 `version/scope/budget/policyVersion`，版本/预算/策略变即失效。
- 外部 package 不再作节点（聚合进依赖）—— 是设计意图（前端 S-2 消费 dependencyEdges），diagnostics 如实报外部 import 丢弃数。

## 验收

- `go build ./...` 通过；`go test ./pkg/api/graph/... ./pkg/graph/neo4j/...` 全绿（新 reader/采样/dependency 单测 + KnowledgeGraph 无回归）；gofmt/vet 干净；golangci `--new-from-rev=HEAD` 零新增告警。
- 响应携带 anchored 函数/方法 + CALLS/RETURNS/IMPLEMENTS/EMBEDS + package dependencyEdges + diagnostics + codeMeta 色/度量/selectionReason。
- KnowledgeGraph/DomainGraph 取数零改动（git diff 证据）。
