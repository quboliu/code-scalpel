# 04 验证 · M3 道路层（含 M3-B Gabriel 骨架走廊）

task: 202606130151-graph-map-visualization

## 构建 / 单测

- `go build ./...` ✅；`go vet ./pkg/api/graph/` ✅；`npx tsc --noEmit`（web/app）✅。
- `go test ./pkg/api/graph/` ✅。新增/更新测试：
  - `TestBuildMapGeoJSONContract`：边 feature 由"直线"改判为"3 级道路"（1 干道+1 街道+1 小路）。
  - `TestBuildRoadNetwork`：干道流量聚合累加、街道复用干道走廊（bundling：街道中段=干道两端点）、确定性。
  - `TestBackboneGabrielCorridor`（M3-B 核心）：三共线区 A-B-C，Gabriel **排除 A-C 直连**（平面性），
    A→C 流量**经 B 走廊路由**（街道 6 点而非直线 4 点），干道落骨架边 A-B/B-C。

## live 验证（真实 dogfood 数据，frontend-verify skill）

栈 `-p deployments`，仅 rebuild server+frontend（读时派生，不重跑 worker）。项目
`code-scalpel (dogfood)` = `971fb8c1-…`。

### 后端 geojson 实测

```
counts: districts 153, buildings 483, highways 241, streets 453, locals 601
highway widthTier 直方图: {1:24, 2:31, 3:44, 4:48, 5:51, 6:43}  ← 流量累加→分级成立
highway 全 2 点 gate→gate: 241/241                              ← 干道=骨架边
street 平均 13.2 点 / 最大 24 点                                 ← 多跳走廊路由
geojson 体积 ≈ 1.20 MB
```

### 截图（`~/WorkSpace/DataVolume/pics/`）

| 截图 | 结论 |
| --- | --- |
| `M3b-路网-世界视图.png` | **平面路网 mesh，无交叉、无穿城**（对比 M3-A 满屏交叉直线）。干道连相邻区、粗细分级。 |
| `M3b-路网-中景.png` | 多区 + 楼卡片 + **清晰路网层级**：粗高速走区间空隙、细街道汇入；走廊 bundling 明显。最像真地图的一张。 |
| `M3b-路网-拉近1.png` | 单区内：街道从楼扇出 → 汇于区闸点 → 并成粗高速离区（匝道汇入高速）。 |
| `M3b-路网-拉近2.png` | 9 次缩放过深、落在区间空隙（非渲染 bug；拉近1 已证内容渲染）。 |

- canvas 773px（无 M2 的 0 高回归）；**console error 全程 0**。

## M3-A → M3-B 缺陷修复对账

| M3-A live 缺陷 | M3-B 结果 |
| --- | --- |
| 干道直线 gate→gate **穿城**（拉近满屏粗灰斜线犁过无关区） | ✅ Gabriel 平面骨架，干道只连相邻区、走区间空隙，不穿城 |
| 世界视图 232 全连接干道**交叉成网** | ✅ 241 骨架边平面无交叉，呈干净路网 mesh |
| 无层级 | ✅ 流量累加 → widthTier 1..6 分级（中央走廊粗=高速） |

## 已知项 / 后续

- **读时派生**（非固化）：roads 是固化坐标的确定性纯函数，read 时算与固化算同果；体积 1.2MB、
  派生 <50ms（dogfood）。Phase 2 = 下沉 layout 包 + 持久化 `RoadClass`/road 几何（P 级，单独走流程）。
- **scale**：O(n³) Gabriel 仅跑社区数（粗粒度，规模可控）；街道走廊使 geojson 增大，redis（AST 215 万边）
  需 decimation + 固化 + 瓦片（既有 scale 后续）。
- **可选打磨**：干道 LOD（世界视图仅显高 tier 骨架）；先 live 验当前已够干净，未做。
