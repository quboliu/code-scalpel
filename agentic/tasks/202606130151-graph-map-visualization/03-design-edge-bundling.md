# 03-设计：符号级边捆绑（文件内街道网格）—— 关系直接画在地图上

> 本文是「⚑ 关键转向」（2026-06-14 用户拍板）的方案设计。跳出卡片覆盖层已下线（dormant），
> 新方向 = 关系**直接画在同一张地图上**（节点真实/固化位置），用**边捆绑**解决杂乱。
> 切片策略：先做单文件垂直切片（`client.go`，93 房间 / 78 内部边），出图对照 `图样式/` 调，再扩全局。

## 目标

- 文件内函数关系边从「每两点一条独立正交直线」（现 `routeOrthogonal`）→ **沿共享街道走廊路由 + 逐段流量累加**，共享段自动合并成粗街道（路网观感）。
- 节点恒在真实固化位置，全局视野下同时看清局部关系（不遮蔽全局、不跳出）。
- 形态对齐 `图样式/`：白卡片 + 正交连线 + 共享走廊 + 按关系类型分色 + 流量分粗细。

## 非目标（本切片）

- 跨文件/全局边捆绑（已有 backbone 走廊，本切片只攻文件内；下一步扩）。
- 双向流量的精细表达（先出净方向箭头，精细化押后）。
- 转弯惩罚/曲率美学微调（先 plain Manhattan Dijkstra 看图，再决定是否加）。
- MVT 瓦片（规模化押后，读时派生 + 缓存先撑）。

## 核心思路：M3 干道思想下沉到符号级

M3 路网已验证的机制：Gabriel 平面骨架 + Dijkstra 走廊 + **逐段流量累加** → 共享段合并成分级干道。
本切片把同一机制**下沉一层**，从「社区/文件级」到「文件内符号级」——这正是此前用 click-to-trace +
跳出卡片绕过的「本项目独有最难点」，现正面解决。

### 文件内街道网格（新建第三层路由图）

房间已网格对齐（`layeredLayout`，本次改为整列对齐：短行按**整列数**居中而非像素居中 →
所有房间落在统一列格 `x = offX + col*(cellW+gapX)`，行带 `y = offY + gapY + row*(cellH+gapY)`）。
在房间**行带之间的"街道"(gap)** 上架正交信道格点：

- **水平信道**（横街，常 Y）：行带之间的 gap 中线 + 顶/底留白线。共 `rows+1` 条，全在 gap 行（不穿房间）。
- **垂直信道**（纵巷，常 X）：列中心 + 相邻列 gap 中心 + 左右留白线。空列中心也纳入（当清空降列用）。
- **格点** = (xs[i], ys[j])；**水平格边**恒通（信道行清空）；**垂直格边**仅当该列在该行带无房间占用时通行（避让房间）。

### 端口与桩

每房间经**列中心**接入其行带的**上/下水平信道**：
- 前向边（callee 在下方行带）：源**下出**（底→下信道），目标**上入**（上信道→顶）。
- 回边/同带：源**上出**，目标**上入**（共用上信道，横向汇流）。
- 反向边（callee 在上方）：源上出，目标**下入**。

桩 = 房间边到信道的短竖段（折线前/后缀，非格边，故 Dijkstra 不穿桩）。

### 路由 + 流量累加 + 捆绑

- 每条关系边在格点上跑 Dijkstra（O(V²)，按 source 端口 memo，同 backbone 风格；V≈ 2·列+1 × 行+1，client.go≈234，最大文件 < ~600）。
- 折线 = `[源桩起点] + Dijkstra 节点坐标 + [目标桩终点]`。
- 每条折线的每个相邻段累加到 `segs[规范段键]`：`flow++`、`byRel[rel]++`、`netDir±`。
- **相邻行带的边全沿两带之间那一条横街路由 → 强捆绑**（路网观感）；跨多带的边在清空纵巷下降，纵巷里捆绑。

### 渲染（前端 style.ts）

- 新图层 `road-bundle-intra`：渲 `kind:bundle scope:intra` 段，**线宽 ∝ flow（widthTier）**、**色 = 主导 relType**（CALLS 青/RETURNS 紫/IMPLEMENTS 靛/EMBEDS 天蓝），`minzoom=zRoom` + LOD。
- `road-bundle-intra-arrow`：段按净方向定向，沿线 `→` 显主导流向。
- 现 `road-call` / `road-call-arrow`（每边 intra 直线）→ 降为 focus-only（filter `__nofocus__`），不再常显；bundle 取代其常显角色。
- 每边 `relEdge` intra 要素**保留在数据层**（几何改为格点路由折线），供未来 focus 重新接入（dormant），但默认不渲。

## 变更点

| 文件 | 改动 |
| --- | --- |
| `pkg/api/graph/map_layout.go` | `layeredLayout` 短行居中改为**整列居中**（整数列偏移），所有房间落统一列格，可路由。 |
| `pkg/api/graph/map_router.go`（新） | `fileRouter`：正交信道格点 + O(V²) Dijkstra（memo）+ 流量累加；`route()` 返回折线并累加 `segs`。 |
| `pkg/api/graph/map_geojson.go` | `buildRooms` intra 边改走 `fileRouter`；emit `kind:bundle` 段要素 + 保留 `relEdge`（路由几何）。 |
| `web/.../_map/lib/style.ts` | 新增 `road-bundle-intra`(+arrow) 图层；`road-call`(+arrow) 降 focus-only。 |

## 兼容性 / 回滚

- 全程**读时纯派生**（同 M3/treemap/A1）：不改 Neo4j schema、不重跑 worker、不改 layout 包持久化。改形态只 rebuild server（秒级）。
- 回滚 = 复原四文件 + rebuild。`fileRouter==nil`（房间 <2）或路由失败 → 回退 `routeOrthogonal` 直线兜底，绝不丢边。
- 确定性：xs/ys 排序、边按 (src,dst,rel) 排序、Dijkstra 同距取最小索引、段键规范化 → 同输入同输出（与 ETag body-hash 缓存兼容）。

## 验证方案

1. **Go 单测**：`map_router_test.go`——格点构造（信道数、避让阻断）、路由折线（端口/桩正确）、流量累加（共享段 flow 合并）、确定性（两次同果）、退化（单房间/单行/无边）。
2. **后端冒烟**：rebuild server，拉 `client.go` 所在项目 geojson，断言 `kind:bundle scope:intra` 段存在、flow 分布合理、无 0 长段。
3. **症状级 live 验证**（frontend-verify puppeteer）：部署 `:3000`，导航到 `client.go` 楼内深缩放，量 bundle 段渲染数 + 截图，console error 门禁。
4. **对照 `图样式/`**：截图与 map.png/map2/3/4 比对走廊捆绑/分色/分粗细观感，Codex 多模态评审循环迭代。

## 诚实预期（已与用户对齐）

捆绑让边干净，但节点密度 ≠ 设计图稀疏（文件 40-200 符号 vs 设计图 4-6）。全局看清的是
**流向 + 区/楼结构**，单节点名仍要 LOD 拉近。本切片成功标准 = 文件内边从「毛线/直来直往」变「带主干的街道网」，对照设计图观感明显趋近。
