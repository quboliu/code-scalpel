# 03 方案设计：recursive clipped weighted power diagram + 共享边平滑

## 候选对比（调研已收口）

| 方案 | 精确平铺 | 有机弯曲 | 面积∝LOC | 紧凑 | 工作量 | 取舍 |
| --- | --- | --- | --- | --- | --- | --- |
| **① clipped weighted power diagram**（选中） | ✅ by construction | ✅ 共享边平滑 | ✅ 权重迭代 ~1% | ✅ | 大 | 满足全部硬标准；需新几何代码 + 1 个布尔裁剪依赖 |
| ② 栅格正确化（cutoff 只在包外缘 + 共享边平滑） | ✅（去 cutoff 后） | ✅ | ⚠️ 近似 | ⚠️ | 中 | 省，但仍受分辨率限制、无真正面积控制 |
| ③ Track-1 形态学闭合补丁 | ❌ 0.44% 残留 | ✅ | ❌ | ⚠️ | 小 | 补丁，达不到硬标准（已否决） |
| 直线平分 / 普通 CVT / bubble treemap | 部分 | ❌/部分 | ❌/部分 | — | — | 均不满足，否决 |

用户已拍板 **①**。

## 最终方案

**核心思想**：把"海洋/海岸线"（包间留白）与"父块内部分给子项"（必须精确平铺）**彻底解耦**——
cutoff 只在**包粒度**决定陆海（包间海洋），包内/文件内一律用 power diagram 精确平铺、裁剪到父块。

### 管线（三层递归）

```
L0 包陆地 + 海岸线（沿用栅格，改为"包粒度"）：
   栅格化平面，每格 → 最近【包】(非文件)，距最近 > cutoff → 海洋。
   包陆块 = 其格的并 → chainEdges 提环 → Chaikin 平滑 → territories.pkg（FINAL）。
   ★ 改"文件粒度"为"包粒度"后，同包两文件之间在此层不产生边界 → 结构上不可能有包内楔子。
   ★ 海洋只在包之间（满足 G5），海岸线沿用现观感（用户认可的版本）。

L1 文件 ⊂ 包（power diagram，裁剪到【已平滑的】包多边形）：
   for 每个包 P（可能 MultiPolygon 多岛）:
     for 每座连通岛 blob:
        seeds = 落在 blob 内的本包文件中心（固化位置，PIN 不动）
        weights = 文件 Rect 面积（∝LOC）
        cells = weightedPowerDiagram(seeds, weights)        # 加性加权 Voronoi，凸胞，铺满平面
        cells = clip(cells, blob)                            # Martínez 布尔裁剪 → 精确平铺 blob
        迭代调权 weights 使 area(cell_i) → 目标面积（~1% 收敛，种子位置不动）
     territories.file[f] = 各 blob 内该文件 cell 的并

L2 符号 ⊂ 文件（power diagram，裁剪到【已平滑的】文件多边形）：
   for 每个文件 F:
     seeds = 符号种子中心（arrangeSymbols，PIN），weights = 符号 Rect 面积（∝LOC）
     同 L1 → territories.symbol[s]
   territories.container[c] = 其成员符号 cell 的布尔并

共享边平滑（保证 G1+G2 同时成立）：
   自顶向下继承：L1 cell 裁剪到【已 Chaikin 平滑的】包多边形 → 海岸线部分逐字继承父曲线（无缝）；
   仅【内部分界线】(power diagram 平分线，被相邻两 cell 共享) 另做 Chaikin（pin 两端点）→ 两侧重合。
   L2 同理继承已平滑的文件边界。
```

### 关键设计决策（含推荐与理由）

- **D1 L0 海洋沿用栅格、改包粒度**：陆海划分本质需要海岸线规则；power diagram 铺满不留海。栅格+cutoff
  在包粒度给出用户认可的自然海岸线 + 包间海洋，且包内楔子结构上消失。→ 复用现有栅格/chainEdges/Chaikin 代码。
- **D2 种子位置 PIN、只调权重**：文件/符号固化位置承载力导向语义（相关者聚拢）。不做 Lloyd 质心迁移（会打散语义），
  只迭代**权重**让面积 ∝ LOC。可选 1–2 步"夹在原位附近的温和 Lloyd"减少细条，默认关闭。
- **D3 裁剪用 Sutherland–Hodgman（凸胞当裁剪窗）—— 零依赖**：power 胞是**凸**的，
  以"父块为 subject、凸胞为裁剪窗"跑 SH 即得 `父块 ∩ 胞`（SH 只要求裁剪窗凸，胞正好凸）。
  因 power 胞铺满平面，`∪(父块∩胞ᵢ)` 精确等于父块，平铺性 by construction。纯 Go ~40 行，
  避开 polyclip-go 依赖 + `go get` 网络风险。**容器并集用"边 XOR"**：容器边 = 不在同容器两符号之间的符号边
  （复用现 `contEdges` 思路），亦无需布尔库。
  - 兜底（R1）：极凹父块在单个凸胞内被切成多块时 SH 可能连成桥；检测自交则回退（保留该胞=父块∩胞的凸包或直接用胞）。
    生产数据父块近似团状、胞局部，此情形罕见。若日后高频出现，再引 `akavel/polyclip-go`（Martínez）替换 SH。
- **D4 平滑 = 自顶向下继承 + 仅内部边 Chaikin**：子块裁剪到已平滑父块→继承父海岸线；内部平分线共享平滑一次。
  保证精确嵌套 + 曲折无缝。**禁止逐 ring 独立平滑**（调研明确：那是缝的来源）。

### 新增 / 变更代码

- **新增 `pkg/api/graph/powerdiagram.go`**（纯几何，可单测）：
  - `type wsite struct{ x, y, w float64 }`
  - `powerCells(sites []wsite, bounds rect) [][]pt`：加性加权 power diagram（半平面裁剪法，移植自 d3-weighted-voronoi 思路），返回每 site 的凸胞。
  - `relaxToAreas(sites, targetAreas, clip polygon, iters, tol) []polygon`：裁剪到 clip + 迭代调权逼近目标面积（PIN 位置）。确定性。
- **新增 `pkg/api/graph/polyclip.go`**（纯 Go，零依赖）：`shClip(subject ring, window convexRing) ring`（Sutherland–Hodgman，凸窗）、容器并集走"边 XOR"。
- **新增 `pkg/api/graph/territory_smooth.go`**：`smoothNestedRings(...)` 自顶向下继承 + 内部边 Chaikin（pin 边界点）。
- **重写 `computeTerritories`**（`map_territory.go`）：编排 L0/L1/L2 + 平滑，输出 `territoryResult`。
  保留 L0 栅格 + chainEdges/chaikinClosed/标签辅助函数；删除细网格符号段（被 power diagram 取代）。
- **`go.mod`**：无新依赖（SH 裁剪 + 边 XOR 并集纯 Go 自实现）。
- **测试**：`powerdiagram_test.go`（凸区平铺、面积∝权重、确定性）；`map_geojson_test.go` 强化精确平铺断言（gap≤0.1%）。

### 实施切片（垂直切片，每片可独立验证）

1. **切片 1 — power diagram 核心**：`powerdiagram.go` + 单测（铺满凸区、面积∝权重 ~1%、确定性）。无集成。
2. **切片 2 — 裁剪 + 递归分区（直边）**：polyclip-go 封装 + L0(包粒度栅格)/L1/L2 编排，输出**直边** territoryResult。
   几何验收：包内/文件内 gap **~0%**（直边即可达精确平铺，先不平滑）。集成走 env flag `CS_MAP_POWER=1` 灰度。
3. **切片 3 — 共享边平滑**：自顶向下继承 + 内部边 Chaikin。验收：gap 仍 ~0% 且海岸线曲折无缝。
4. **切片 4 — cutover + 验证**：去 flag 设为默认（旧栅格法保留一版做对照后删）、部署 live、几何 + puppeteer 截图验收、CodeX 全面审核。

### 接口 / 数据结构变更

- 对外契约 `computeTerritories(...) territoryResult` **签名不变**（输入输出一致）→ `buildMapGeoJSON`/前端零改动。
- 内部新增上述纯几何类型，不出包。

### 兼容性 / 回滚

- **灰度**：切片 2/3 用 `CS_MAP_POWER` env 开关，旧栅格法（含 Track-1 fallback 思路）保留至切片 4 验收通过。
- **回滚**：关 flag 即回旧栅格法；切片 4 cutover 后若线上异常，revert 单个 commit 即恢复。
- **缓存**：几何变 → ETag body-hash 自动失效重算，无需手动清。
- **不丢功能**：四级色块 + 标签锚点 + islandCount/spread/color/minLabelZoom 等全部对等保留（重构不退化，硬验证）。

### 三高（工业级）

- **高性能**：n 小（包内文件/文件内符号数十），power diagram O(n²)/迭代亦亚毫秒；总计百毫秒级，且结果走 ETag 缓存。
- **高可用**：每层 power diagram/裁剪失败 → 兜底（单 cell = 父块 / 回退矩形），绝不整图崩；fail 不 panic。
- **高并发**：纯函数、无共享态、确定性 → 可按包并行（本期先串行，n 小不需要；预留）。

### 验证方案

- 单测：`powerdiagram_test.go`（铺满、面积、确定性）、`map_geojson_test.go`（精确平铺 gap≤0.1% + 嵌套）。
- 几何层（shapely）：拉 live geojson 测"父块面积 − 子块并集"全局 + 逐包 gap ≤0.1%；面积∝LOC 抽样相关度。
- 症状层：puppeteer 截图 dogfood api/graph、diagramset、exporter、sandbox（Track-1 最差包）肉眼无缝 + 曲折 + 有海洋。
- 行为保持：四级产物计数 + 标签存在性对比旧版不退化。
- CodeX 全面审核（用户硬要求）。
