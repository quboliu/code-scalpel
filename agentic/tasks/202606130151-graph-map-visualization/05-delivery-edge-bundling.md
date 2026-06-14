# 05-交付：符号级边捆绑（文件内街道网格）—— client.go 垂直切片

## 一句话

把 M3 干道思想（Gabriel 骨架 + Dijkstra 走廊 + 逐段流量累加 = bundling）**下沉到符号级**：文件内
函数/类型关系边从「每两点一条独立直线」改为**沿文件内街道网格路由 + 流量累加 → 共享段合并成粗街道**。
关系直接画在同一张地图上（节点真实/固化位置），全局视野下同时看清局部关系——不再跳出卡片遮蔽全局。

## 已完成（land + live 验）

- **路由器 `pkg/api/graph/map_router.go`（新）**：`fileRouter` 正交信道格点（房间行带间 gap 架横/纵信道，
  垂直信道避让房间）+ O(V²) Dijkstra（按 source 端口 memo）+ 逐段流量累加（按 relType 分桶 + 净方向）。
  `buildBundleFeatures` emit `kind:bundle` 段：flow/widthTier/domRel/dir/**stub**。
- **`layeredLayout` 整列对齐**（`map_layout.go`）：短行按整数列居中，所有房间落统一列格 → 可路由。
- **`buildRooms` 接线**（`map_geojson.go`）：intra 边走 `fileRouter`，emit bundle 段 + 保留 relEdge（路由几何，供未来 focus）。
- **前端 `style.ts`**：`road-bundle-intra`(+arrow) 渲捆绑街道——**色 = 主导 relType**（teal CALLS/紫 RETURNS/靛 IMPLEMENTS/天蓝 EMBEDS）、
  **线宽**：stub(接入桩) 恒细梯级 / 街道段按 flow 强 trunk/branch 对比（zoom 最外层 + 数据驱动 case）；
  方向箭头（净流向）。`road-call`(每边直线) 降 focus-only。**LOD 握手**：跨文件 road-call-cross/street/local 在 zRoom 前淡出（消除穿卡片对角线噪声）。
- **`MapLibreView.tsx`**：DIM 数组改引新 bundle 层（修 road-call-arrow 已删致 getPaintProperty 抛错的隐患）。

## 验证

- **单测**：`map_router_test.go` 7 例 + `TestBuildRooms`（加 bundle 断言）全 PASS；`go vet` 0。
- **后端 live**：geojson bundle=5100 段、flow 1–18、stub True1793/False3307、0 零长段；client.go 单文件 93 房/236 段/maxflow18。
- **前端 live（fail-closed）**：`scripts/verify-bundle.cjs` 全楼渲 bundle=275/room=103/label=78、**console error 0 / warn 0**，
  内置 `bundle>0` 断言（防静默渲染失败）。截图 `/tmp/bundle_whole_client.png`、`/tmp/bundle_detail_+2.png`。
- **对抗评审（多维 workflow，对照 图样式/）**：Map Bundling Quality 92（机制真有效无 bug）、配色 79、对齐设计 62、保真度 52→改后回升；overall 64→改后。

## 关键事故与根因解（教训）

1. **评审揪出 P1 根因**：竖向接入桩按 flow 加宽 → 全楼糊成均质密网。但评审「竖段=桩 → 全恒细」的模型**错**——
   自上而下调用链让**纵向街道也是 trunk**（vert maxflow18 > horiz15）。一刀切恒细把主干杀没了（截图实证：竖 trunk 消失）。
   **正解 = 按 stub（房间边↔信道）而非朝向分**：stub 恒细、信道段（含纵向）按 flow 加宽。**不盲信评审，自己 live 验**（[[feedback_claude_host_reviews_codex]]）。
2. **MapLibre 静默渲染失败盲点**：`case` 里嵌 `zoom interpolate` 非法 → 整层不渲，**且不报 console.error**（bundle=0 但 0 error）。
   靠 `queryRenderedFeatures` 量出 0 才抓到（[[lessons_probe_overstates_verify_by_running]]：量不靠看）。**正解**：zoom 必须最外层、数据驱动 case 作 stop 值；
   verify 脚本补 **warn 捕获 + bundle>0 fail-closed 断言**。
3. **对角线证据定位**：穿卡片对角线 = 跨文件边（road-call-cross131+street81+local8），非 intra bug → LOD 在 zRoom 前淡出（[[feedback_root_cause_no_workaround]]，证据非猜测）。

## Follow-up（评审 topIssues，按收益排序，下一切片）

- **跨文件边正式捆绑**（本轮房间层故意淡出）：沿 backbone 走廊路由 + 流量累加，cross 也成街道。
- **几何级圆角倒角**（评审 P1，纠错：line-join round 对 0.5-1.4px 细线无效，需折线拐点插弧采样点）——最大单点优雅增益。
- **卡片 name + 副标题两层**（类型/行号）：对齐设计图信息密度。
- 类型色图例面板；包级淡色块围合（需后端包边界 + 同包聚类，large）。
- 规模化：bundle +5100 段 → MVT 瓦片；双向流量精细表达；列聚类容差调优降信道密度（谨慎，保路由可达）。

## 续：跨文件边捆绑（全图连成路网，commit 待填）

intra 切片闭环后，按评审 topIssues 第一项继续把**跨文件关系边也捆绑**：
- `buildBundleFeatures` 泛化为 `(scope, idPrefix, segs, proj)`；新增 `accumulatePoly` 复用于 intra/cross。
- `buildRooms` crossEdges 循环：沿 backbone 走廊路由的折线**逐段累加进全局 `crossSegs`**（同 file-pair/comm-pair 符号边
  共用 gate 段 → 合并成粗走廊；fan 腿不标 stub，靠低 flow 自然变细 = 近楼发散/走廊汇聚的 fan-in 观感），emit `scope:cross` bundle。
- 前端：旧 `road-call-cross`（838 毛线/淡背景）+ 死代码 `callRoadFilter` 删除，换 `road-bundle-cross`(+arrow)——
  色按主导 relType、宽按 flow、`minzoom=wz+4` 在 M3 文件路淡出后 fade-in 接管房间层跨楼连接；画在 intra 之下（局部细节在上）。
- `MapLibreView` DIM 数组换引 cross bundle 层。

验证：go test/vet 全绿；geojson **cross bundle 3171 段、flow max 130、mean 4.02**（强捆绑）；
前端 live 全楼 intra275/cross72/room103、wider z9.6 cross86、**console error 0 warn 0**。
截图 `/tmp/bundle_wide_z9.6.png`：跨楼 teal 走廊汇于 backbone gate hub、fan-out 到各房间 = 路网/transit map 观感；
`/tmp/bundle_whole_client.png`：client.go 楼内街道 + 跨楼走廊同框（局部在全局下可见，兑现用户初衷）。
**已知张力**：building-overview 跨楼走廊会叠在卡片上（全局连接的代价，已 LOD fade-in 控制、bundling 已从 838 毛线降到 3171 有意义走廊）。

## 续二：拐点圆角倒角（连线优雅度，commit 待填）

按评审「连线优雅度最大单点增益」做几何级圆角（纠正评审：line-join:round 对 2 点细线无效）：
- `map_router.go` `filletPolyline`：折线每个非共线拐点 → 二次贝塞尔圆弧（每侧按入射段长比例 `filletFrac=0.35` 回切、
  capped `cellW*0.6`，`filletArcPts=3` 采样）。**关键性质**：回切量只依赖入射段本身 → 任一共享段切点与来向无关，
  **直线中段仍重合 = bundling 保持**，只有转角弧按转向分叉（= 主干直行粗、转弯支线弧形分离的 transit-map 观感）。
- 在 `route()` 累加前对 intra 折线倒角（cross 暂不倒角——已是 backbone 斜线、本就有机）。
- 测试：新增 `TestFilletPolyline`（圆角/端点保持/共线不倒角/退化）+ 把 bundling 测试改为 fillet-robust
  （直接测 `accumulatePoly` 累加内核 + `TestRoute_SharedChannelAfterFillet` 端到端扫共享中段）。10 例全 PASS。

验证：live 截图 `/tmp/bundle_detail_+2.png` 拐角变平滑圆弧（stub 优雅汇入街道、街道转弯成弧），对齐设计图圆角连线。
**已知代价**：intra 段 5100→17588（每拐点 ~4 弧采样段）、geojson 680KB→1.04MB（压缩）。当前项目规模前端渲染流畅
（fitBounds 1090 段、console 0），但**全局规模化须降弧密度/只倒角粗 trunk/上 MVT 瓦片**（follow-up）。

## 闭环结论

文件内符号级边捆绑垂直切片**已闭环**：机制真有效（评审 92）、live 渲染为带主干的街道网（trunk/branch 对比、关系分色、方向箭头）、
对照设计图观感明显趋近。诚实预期兑现（节点密度≠设计图稀疏，看清的是流向+街道结构）。优雅度/卡片信息层级/跨文件捆绑为后续切片。
