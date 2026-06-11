# 交付总结：M7 地图级确定性布局 P1

## 需求分析摘要

本趟交付 ADR 0021 的 P1：后端核心 S1+S2。目标是新增确定性地图布局库、Neo4j 分页读写适配、社区对聚合持久化、worker 成功后异步触发接缝，并维持分析成功与布局失败解耦。不触碰前端、`pkg/api`、`pkg/artifact`。

## 现状分析摘要

原系统布局在前端运行时计算，后端没有坐标、社区、版本与社区干线聚合。Neo4j 已有批量写入、索引入口和增量写图；worker 已有 insights 异步预构建模式，可对称接入 layout。

## 设计方案摘要

- `pkg/graph/layout` 作为纯库，输入为 provider 接口，不直连 Neo4j。
- L1 对 Package 图做确定性 Louvain 社区检测；平局按节点 id 字典序决断。
- L2 在社区内按 File shelf-pack/网格确定性摆放；L3 在文件格子内按 kind/name/id 稳定排列符号。
- Neo4j 适配层分页读取可视层节点/边，批量写回 `layout_x/layout_y/community_id/layout_version`。
- 社区对聚合持久化在 Neo4j 派生节点/关系中：`:LayoutCommunity` + `:LAYOUT_COMMUNITY_EDGE`，关系属性保存 `community_a/community_b/semantic_class/edge_count/layout_version`。
- Worker 在 job 成功后重读 `completed_at` 作为 `layout_version`，异步触发布局，失败只记录 warning/metrics。

## 实施内容

- 新增 `pkg/graph/layout`：provider 接口、确定性 Louvain、三层布局、社区对聚合、确定性/平局/语义分类单测和 1e3/1e4/1e5 基准。
- 新增 `pkg/graph/neo4j/layout.go`：布局 precomputer、per-project PG advisory lock、Neo4j keyset 分页读取、批量坐标写回、社区聚合写回。
- 扩展 `EnsureIndexes`：新增 `(project_id, community_id)` 与 layout community 版本索引。
- 扩展 `pkg/worker`：`LayoutPrecomputer` 接口、成功后异步触发、版本键取 `completed_at`。
- 扩展 `cmd/worker`：注入 Neo4j layout precomputer。
- 扩展 `pkg/metrics`：布局时长、节点规模、预构建结果指标。

## 验证结果

- `GOCACHE=/tmp/go-build-cache-m7 go build ./...`：通过。
- `GOCACHE=/tmp/go-build-cache-m7 go test ./...`：通过。
- 布局基准复跑通过，1e5 合成图 `Compute` 约 588ms、Louvain 约 342ms。

## 交付总结与闭环结论

P1 已闭环。后端已具备确定性坐标预计算、版本写回、社区 id 写回、社区干线聚合与 worker 成功触发接缝。P2 可在不重新设计布局管道的前提下扩展 graph API 和前端只读消费。
