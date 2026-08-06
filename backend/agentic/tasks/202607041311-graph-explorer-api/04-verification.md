# 04 部署与验证 — graph-explorer-api

> codex 实施轮的原始验证记录见 git 历史（342a9fb 版本）；本文件为 Claude review / 重写 / 部署后的最终验证记录。

## 构建与单测

- `go build ./...` 通过；`go test ./pkg/api/... ./pkg/graph/...` 全绿。
- handler 单测（memstore fake + sqlite 内存库）覆盖：六端点正常路径、参数钳位（ids/depth/limit）、truncated 标记、403（非属主）、503（读模型缺失）、400（参数错误）、**elementId→traversal key 解析桥**、**embedding 剥离**、**限流 429**。

## 部署

- `feat/graph-explorer-api` 两个 commit（342a9fb 六件套 + 限流；6582894 验证修复）ff-merge 进部署线 `feat/studio-nodes`。
- 主 checkout `docker compose -f deployments/docker-compose.yml build server && up -d server`，约 20s 后 `/health` 200。

## live 症状级验证（demo 项目 prometheus，PID f3a5cb5a-…）

### 首轮（暴露 4 个问题 → 修复后二轮复验）

| 问题 | 证据 | 修复 |
| --- | --- | --- |
| neighbors 节点带全量 embedding 向量 | 响应含数百 float / 节点 | explorer 专用映射剥离 embedding（修复后 439 字节） |
| 空边集序列化为 JSON null | `j.edges.length` 抛错 | `make([]GraphEdge, 0)`，恒为数组 |
| search 的 type 全空 | live Cypher 实证 9006 节点 0 个有 `kind` 属性 | SearchEntities Cypher kind 走 label coalesce（共享根因修，agent 工具同受益） |
| 限流串行打不出 429 | 串行 5 发全 200（~400ms/发被 1rps 回填追平） | 无代码问题；改并发复验 |

### 二轮复验结果（全部通过）

| 端点 | 结果 |
| --- | --- |
| GET /graph/schema | 13 labels / 8 rel types / 11 property keys；Function 6701 / CALLS 452 与实况一致 |
| GET /graph/statistics | total_nodes=9006 / total_edges=2877；与 catalog_total=8943 自洽（差值为 LayoutCommunity 等系统节点） |
| GET /graph/search?q=Scan | 5 hits，type 均正确为 Function，返回 element_id |
| GET /graph/neighbors | 真实 CALLS 种子 + direction=out&types=CALLS → 精确返回 2 nodes / 1 edge；embedding 已剥；edges 恒为数组 |
| GET /graph/subgraph | 两点导出 2 nodes / 1 edge，类型正确（Method） |
| GET /graph/analysis/all-paths | **elementId 入参** → 1 条真路径（depth 1, CALLS），解析桥生效 |
| POST /graph/query 限流 | 并发 8 发 = 3×200 + 5×429，精确符合 burst 3 / 1 rps |
| 回归 | GET /graph、layout/communities、catalog、insights 全部 200 |

## 已知边界（不阻塞）

- statistics 的 nodes_by_type 首位是基类 `Entity`（8943），前端展示时应过滤基类；任务 ②（前端探索器）对接时处理。
- demo 图谱边密度低（2877 边 / 9006 节点），标准库符号常无边，属数据现状而非端点缺陷。
