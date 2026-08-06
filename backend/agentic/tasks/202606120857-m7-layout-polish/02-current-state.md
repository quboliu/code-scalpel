# 02 现状分析

## 文档信息

- Task ID: 202606120857-m7-layout-polish
- 需求标题: M7 布局帧率仪器化、增量重排收口、剧变阈值可配置
- 日期: 2026-06-12
- 负责人: Codex

## 1. 当前实现位置

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `docs/adr/0021-deterministic-map-layout.md` | M7 布局与帧率闸门决策 | 否 |
| `web/.../_v2/components/V2GraphView.tsx` | React Flow V2 图谱画布、L1/L2/L3 构图 | 是 |
| `web/.../_v2/lib/mapEdges.ts` | 确定性边几何与语义样式 | 否 |
| `web/.../_v2/components/edges/DeterministicEdge.tsx` | React Flow 自定义确定性边 | 否 |
| `pkg/graph/layout/types.go` | 后端确定性布局与增量合成 | 小改 |
| `pkg/graph/neo4j/layout.go` | 布局 precomputer、Neo4j 读写与增量入口 | 是 |
| `pkg/worker/worker.go` | 分析成功后触发布局预计算 | 否或测 |
| `internal/config/config.go` | env 配置定义 | 是 |
| `cmd/worker/main.go`、`pkg/api/router.go` | precomputer 构造接线 | 是 |

## 2. 当前数据流 / 调用链

```text
= worker analysis 成功
  -> WriteIRIncremental 返回 IncrementalWriteStats
  -> layoutChangeStats.Store(job.ID, stats)
  -> triggerLayoutPrebuildOnSuccess
  -> 若 precomputer 支持增量接口，则 ComputeProjectLayoutIncremental
  -> readExistingLayout + layout.ComputeIncremental
  -> WriteLayout 写回 layout_x/layout_y/community_id/layout_version
```

手动 rebuild endpoint 走 `ComputeProjectLayout`，保持全量重建语义。

## 3. 当前实现机制

- `layout.ComputeIncremental` 会先计算当前布局；没有 previous 或剧变超过阈值时全量重算。
- 未剧变时，`affectedCommunities` 根据新增/修改/删除节点标记受影响社区。
- `composeIncrementalResult` 对未受影响社区复用旧坐标，对受影响社区按冻结后的社区 anchor 偏移当前重算结果。
- `pkg/worker/worker.go` 已在重分析写 Neo4j 后保存 `IncrementalWriteStats`，布局预计算时优先走增量接口。

## 4. 已知问题

- 前端没有帧率 overlay，无法直接对照 ADR 0021 的 L1/L2/L3 闸门。
- `layout.Options.withDefaults` 内剧变阈值默认 8，precomputer 目前始终传 `layout.Options{}`，部署侧不可调。
- 已有单测证明未受影响社区坐标不变，但还缺针对剧变阈值边界的可配置证明。

## 5. 上下游影响

- 上游依赖: 分析 job、增量写入 stats、Neo4j 已有 layout 属性。
- 下游影响: 前端只显示观测 overlay；后端阈值配置只影响是否全量重算，不改变默认行为。

## 6. 现状结论

- 当前方案是否满足需求: 部分满足。增量重排已接入 worker 重分析链路，但前端 FPS 仪器化缺失，剧变阈值不可配置。
- 主要缺口: FPS overlay 与配置传递。
- 后续设计重点: 保持默认零开销、默认 8 兼容、增加最小单测证明阈值可控。
