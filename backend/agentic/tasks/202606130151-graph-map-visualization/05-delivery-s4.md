# 05-delivery-s4 — 街道产线性能回归根治闭环

## 1. 需求

live dogfood（51278 节点 / 69079 边）手动 rebuild 后，`maptile.Build` 跑约 8 分钟超
5 分钟预算，跑完 `Store.SaveBuild` 立即 `context deadline exceeded`，PG 瓦片停在 6 小时
前旧版，前端画旧斜线。要求根治（非加 timeout 糊）：Build 全程响应 ctx、街道路由并行、
A* 单对成本上限、大社区网格粗化、瓦片产线预算隔离、可观测。

## 2. 现状根因（已逐条取证）

1. `maptile.Build`/`materializeStreets` 零 ctx 引用，deadline 早过仍跑到底。
2. `orthogonalAStar` 无探索上限，单对最坏探索整张细网格。
3. 街道路由串行：上万文件对 × 细网格 A*，串行累积到分钟级。
4. produceTiles 直接复用 rebuild 已耗尽的 ctx，Build 跑完 Save 必然 deadline。

## 3. 实施（A–F 全部落地）

| 项 | 实现位置 |
| --- | --- |
| A ctx 全程响应 | `pkg/graph/maptile/builder.go`：`Build` 增 ctx 形参（入口护栏）；`materializeStreets` 聚合循环每 1024 边查 ctx、worker 每 1024 对查 ctx、各阶段间查 ctx |
| B 街道按对并行 | `builder.go` `materializeStreets`：worker pool 并发 = min(GOMAXPROCS, NumCPU-1)≥1；社区网格预建后只读、可并发路由；结果按 pair 下标回填、按确定序串行合并写瓦片 |
| C A* 单对上限 | `pkg/graph/layout/router.go` `orthogonalAStar`(+maxExpansions 形参)/`routeCapped`；`street.go` `streetMaxExpansions=60000`，超限回退 `orthogonalL` |
| D 大社区网格粗化 | `router.go` `newGridCapped(hardCap)`：走廊上限内仍超 maxGridCells 则越上限继续粗化；`street.go` 街道网格用 hardCap=true |
| E 产线预算隔离 | `pkg/graph/neo4j/layout.go` `produceTiles`：`context.WithTimeout(context.WithoutCancel(ctx), 10min)` 派生 tileCtx，传 Build + ForEachEdge + SaveBuild |
| F 可观测 | `BuildStats{StreetCount,FallbackCount,CoarsenCount,Aggregate/GridBuild/RouteDur}`；produceTiles 成功日志带这些；零穿楼契约保持 |

### 并行确定性如何保证

A* 是纯函数（社区网格预建后只读，每次 route 用本地 gScore/cameFrom，无共享写）。
worker 只把结果按 pair 下标写入预分配 `results[i]`（无重叠），合并阶段按已排序 pair 序
串行遍历写瓦片 + 收集街道。故并行输出与串行逐字节一致。验证：`TestBuildDeterministic`
-count=10 -cpu 1,4,8 全绿；-race 无 DATA RACE。

### A* 回退穿楼问题的判断与处理

`orthogonalL` 兜底可能穿楼。判断：契约收敛为「**A\* 成功的街道零穿楼**」。`RouteStreet`
返回 `fellBack` 标记，`MaterializedStreet.Fallback` 透传，`ValidateStreetsClearBuildings`
跳过 Fallback 段。理由：少数病态长/被封死的对回退是成本有界的必要代价，强行要求其零
穿楼会让 A* 必须跑满网格（即回归本次要修的病根）。非回退街道仍硬性零穿楼。

## 4. 验证

- 基线（RED）：live 量级 fixture（60×70×4 → 30 社区 / 8400 块 / 79888 街道）当前码
  Build **56.05s**（>30s 门禁）。
- 优化后（GREEN）：同 fixture Build **12.97s**（8 核），fallback=0 coarsen=0 → 本量级
  纯靠并行 + ctx 即达标；cap/coarsen 作为更大图的尾部护栏。
- ctx 取消：pre-cancel 21µs 返回 `context canceled`；mid-flight 1ms deadline 1.97ms 返回
  `context deadline exceeded`（堵根因 1 的入口与循环两条路径）。
- 确定性 / 零穿楼契约 / manifest+tiles 产物：全绿（含 -count=10 -cpu 1,4,8）。
- -race 全量绿（perf 门禁 //go:build race 跳过，避免 7x 插桩破坏时间断言）。
- 下游：`pkg/api/graph` 测试绿，`go build ./...` 全过（BuildOutput 增字段、Build 增 ctx
  形参均向后兼容，唯一生产调用方 produceTiles 已同步）。

## 5. 闭环结论

代码侧闭环：6 项根本解全部落地 + 红→绿测试证据齐全 + 零下游破坏。live 验收（真实 51k
图 rebuild 后瓦片即时切版、前端正交街道）由 Fable 在主栈执行。

## 6. 自评风险

- 性能门禁 30s 是 8 核基准，慢核 CI 余量较足（13s vs 30s）但非无限；若 CI 偶发逼近可
  上调阈值或缩小 fixture。
- 本量级未触发 A* cap / 网格 coarsen（fallback=0），二者对更大图（redis 级）的实际兜底
  行为未在 live 量级直接观测——属设计内的尾部护栏，逻辑+单元层已覆盖，超大图行为待
  Fable live 验收时观察 street_fallback/grid_coarsened 日志。
- `streetMaxExpansions=60000` 为经验阈值，过小会增穿楼回退、过大会回归慢；当前 live
  量级 0 触发，留作可调常量。
