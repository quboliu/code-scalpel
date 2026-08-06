# Claude 评审输出：图谱地图路网几何与边线美化

评审对象：`pkg/api/graph/map_*.go` + `web/.../graph/map/_map/*`，约束 ADR 0023/0024/0025。
方法：通读后端派生链与前端样式/交互层，并用 grep 实证关键调用方（区分 live / dead）。
结论一句话：**用户的直觉完全正确，而且问题比"线太直"更深——活跃渲染路径里根本没有任何曲线/圆角，唯一的圆角原语 `filletPolyline` 连同整套正交网格路由器已成死代码（只被单测调用）。** 这不是样式问题，是几何算法问题。

---

## 1. 现状复盘：边线从数据到渲染的真实链路

### 1.1 数据来源
- `computeMapGeoJSON`（map_geojson.go:79）并行读 Neo4j 四源：`ReadLayoutGeometry`（社区/文件固化几何）、`ReadProjectSymbols`、`ReadProjectRelEdges`（符号↔符号关系，带 RelType）、`ReadProjectMembership`。
- `result.EdgeRoutes` = 固化布局产出的**文件级**边（带 `Weight / SemanticClass / CrossCommunity / Arrow`）。符号级关系来自 `relEdges`。

### 1.2 派生成四类"边在地图上的表达"
| 类别 | 入口 | 路由方式 | 几何形态 |
| --- | --- | --- | --- |
| **highway 干道** | `buildRoadNetwork` 712-732 | 社区 Gabriel 骨架边 gate→gate | **两点直线** `[gu,gv]`，零中间点 |
| **street 街道**（跨社区文件边） | 735-793 | `routeAlongBackbone(commBB,…)` | 折线（源→沿途 gate→目标），**无圆角**；缺骨架退 `[src,dst]` 两点直线 |
| **local 小路**（社区内文件边） | 757-773 | `routeAlongBackbone(fileBB,…)` | 同上折线，**无圆角**；缺骨架退两点直线 |
| **intra bundle**（文件内符号边） | buildRooms 1317-1374 | `symbolBackbone`=`pointsToBackbone`（gate=节点中心本身）→ `routeAlongBackbone` → `compactPolyline`（仅去重） | 折线穿过符号中心，**无圆角** |
| **cross bundle**（跨文件符号边） | 1379-1443 | fileBB/commBB `routeAlongBackbone` | 折线，**无圆角**；缺骨架退 `[sc,dc]` 两点直线 |

### 1.3 常显 vs 点击高亮 vs 残留
- **常显路网**（前端真正渲染的层，style.ts）：`road-highway(-casing)`、`road-street(-arrow)`、`road-local`、`road-bundle-cross(-arrow)`、`road-bundle-intra(-arrow)`。
- **bundle 段的产物形态**：`buildBundleFeatures`（map_router.go:409-413）把每个累加段 emit 成**独立的 2 点 LineString** `[a,b]`，带 `segmentId/roadSegmentId/flow/widthTier/domRel/dir/stub/scope`。这是 ADR 0024"RoadSegment 是最小高亮单位"的落地——但代价见 §2.2。
- **relEdge feature**：每条关系另 emit 一条 `kind:"relEdge"`（带 `pathId/relType/source/target/segmentIds`），**前端无任何图层渲染 `kind==relEdge`**（grep 实证：style.ts 里 relEdge 只出现在注释）。所以它是纯数据要素，承载点击高亮所需的 `segmentIds`，不产生视觉噪声——这是对的。
- **点击高亮**：前端 `collectSymbolRoads`（MapLibreView 651-665）读 relEdge 的 `segmentIds` → `setRoadHighlight` 对既有 `road-bundle-highlight*` 图层 `setFilter`。symbol / file / package 三态全走这条路（package 真聚合包内所有文件符号的一跳段，927 行）。**无客户端织线，符合 ADR 0024。**
- **独立 focus line 残留**：`FOCUS_SOURCE` + `focus-edge-line/arrow` 图层是**死代码**（只被 `setData(EMPTY_FC)` 清空、从不注入）；`FocusSubgraph.tsx` 仍用 SVG path 在客户端画正交连线（84-91 行）且仍被 `{focus && <FocusSubgraph/>}` 条件渲染，但 `focus` state 只能由 dormant 的 `focusById` 触发，外部点击不触发——属"已隔离未删除"的违章残留。

### 1.4 LOD 显隐
- highway：**无 minzoom，全程常显**，opacity 从 wz 的 0.1 ramp 到 wz+2.5 的 0.5。
- street：`minzoom=wz+1`，opacity 在 wz+4.5 前快速淡出到 0.04。
- local：`minzoom=wz+2`，wz+4.5 前淡出到 0.06。
- bundle-intra/cross：`minzoom≈wz+4..5`（zRoom），深 LOD 才显。
- 即 file 级路（street/local）与 symbol 级路（bundle）基本**错峰**；highway 是唯一全程叠加项。

### 1.5 哪里回退成纯直线
四处两点直线兜底：highway 本就是两点（720-722）；street/local 缺骨架（770-773）；intra 符号缺 backbone（1349-1351）；cross 缺骨架（1417-1419）。

---

## 2. 根因判断：为什么是"密集玻璃丝/光纤直线"

按 prompt 要求分类，逐条给实证判定：

### 2.1 几何算法问题 —— ★主因，成立且比用户想的更严重
**活跃渲染路径里没有任何曲线或圆角。** 唯一的圆角原语 `filletPolyline`（map_router.go:434）连同整套正交网格路由器 `fileRouter`/`newFileRouter`，按 ADR 0025 的迁移决策已被符号级 backbone 取代，**现在只被 `map_router_test.go` 调用**：

```
grep 实证（pkg/api/graph）：
  newFileRouter 非测试调用方 = 0
  fileRouter.route 非测试调用方 = 0
  filletPolyline 非测试调用方 = 0
```

所以"该拐弯处用圆弧过渡"的能力存在于代码库，却**不在任何用户能看到的路径上**。活跃路径产出的每条线要么是两点直线，要么是直线段折线（拐点是硬尖角）。用户猜测 #1（大量长直/兜底直线）、#2（都直来直去）、#6（采样不足、line-join 救不了）**全部成立**。

### 2.2 RoadSegment 逐段切割把折线打散成独立两点直线 —— ★主因，与样式交互放大
`buildBundleFeatures` 把每段 emit 成**独立 2 点 LineString**。后果：MapLibre 的 `line-join:round`（style.ts 多处设置）在这些要素上**完全失效**——一个要素只有两点、没有内部拐点可圆角，`line-cap:round` 只圆线头尾。代码注释自己就承认（map_router.go:250：「line-join:round 对 2 点细线无效，必须几何级」）——但"几何级圆角"恰恰是死掉的 `filletPolyline`。**这就是"明明设了 round 还是硬直"的直接技术解释，印证用户猜测 #6 且更彻底。**

### 2.3 符号级 gate = 符号中心，路网"穿过节点中心" —— ★主因
`pointsToBackbone` 的 gateFunc 直接 `return bb.center[from]`（map_geojson.go:906-908），即符号级 backbone 边的出入口就是符号圆徽章的中心。`routeAlongBackbone` 于是产出"源中心→中间符号中心→目标中心"的折线，**不避让任何符号/色块**，视觉上是一束束穿过圆徽章的直辐条（hub/star 观感）——这正是"玻璃丝"的来源。对照文件级用 `regionsToBackbone` 的 `BoundaryExit`（边界出口）尚有"匝道接驳"折角，符号级连这点折角都没有。

### 2.4 LOD/显隐策略问题 —— 部分成立，非主因
用户猜测 #3（多层 LOD 同显造成叠加过密）**部分成立但已被缓解**：street/local 与 bundle 基本错峰（§1.4）。真正的问题不是"多层同显"，而是**每一层本身就是直线网**——即便错峰，看到的还是直线。唯一全程叠加的是 highway，在中景会与 street 并存。

### 2.5 视觉样式问题 —— 成立，但是末端
bundle 不透明度 0.82–0.95、cross 0.62、arrow 层在密网上加杂乱（用户猜测 #4/#5 成立）。但**调样式治标**：调淡、降 arrow 门槛能减噪，直线本质不变。用户已明确"不要假美化"，故归为最后一档。

### 2.6 数据密度问题 —— 对大项目成立，对默认样例非主因
bundling 已合并共享段，但符号级 Gabriel 图在符号多的文件里边数 O(n)，加上 redis 这类项目数百万边（见 memory `project_joern_edge_granularity`），深 LOD 下 bundle 段数仍巨大。对 dogfood/默认样例不是主因，对 redis 是放大器。

### 2.7 ADR 0024 落地不完整问题 —— 基本完整，仅产物持久化缺位
点击高亮、信息框、LLM 解说**全部合规**（§1.3、§5）。唯一架构性缺口：ADR 0024 决策 8 的 **Map Road Artifact 持久化未落地**——现在是 read-time 纯派生 + `mapGeoCache` 内存缓存（map_geojson.go:57-73），没有把 `RoadSegment[]/RelationshipPath[]/实体索引` 落库。当前体量够用，但 §3 方案 C 必须补。

### 2.8 旧实现残留问题 —— 成立，三处死代码
(a) `fileRouter`/`newFileRouter`/`filletPolyline` 整套正交路由器——**仅单测调用，且单测在测死代码 = 假信心**；(b) `FOCUS_SOURCE` + `focus-edge-*` 死图层；(c) `FocusSubgraph.tsx` 客户端 SVG 织线（已隔离未删）。`relEdge` 数据要素保留是对的，不算残留。

---

## 3. 候选方案（三档）

### 方案 A —— 小改视觉参数（治标）
**改动**：降 bundle/cross opacity、收紧 arrow `flow` 门槛、加 `line-blur`、调 zoom 阈值进一步错峰、highway 加 minzoom。仅动 style.ts。
- ADR 0024 兼容性：完全兼容（不动契约）。
- 破坏点击高亮 / 段归属：否。
- 性能风险：零。
- 视觉收益：**低**——直线还是直线。
- 验证：puppeteer 三档截图对比。
- 一步到位：否。用户已否决"假美化"，不建议作为主方案，可作 C 落地前的临时降噪。

### 方案 B —— 中改路径几何（曲线化，推荐作第一步）
**改动**：把"几何级平滑"接进活跃路径，三件事一起做：
1. **复活 `filletPolyline` 进活跃路径**：在 `routeAlongBackbone` 产出后、`accumulate*` 之前对折线倒角。其关键性质（按入射段长比例回切 → 共享段切点与来向无关 → bundling 与 segmentId 稳定）map_router.go:431-432 已论证过，可直接复用。
2. **gate 从"符号中心"改为"徽章圆周接驳点"**：给 `pointsToBackbone` 的 gateFunc 按出入方向取圆周交点（类比 file 的 `BoundaryExit`），线从徽章边缘出入而非穿心。
3. 弧采样点必须走 `quantize`，保证 `segmentKey` 稳定（fillet 后 segmentId 不抖）。
- 改动范围：map_geojson.go 符号/cross/file 路由段 + map_router.go fillet 复活 + 极少 style。
- ADR 0024 兼容性：兼容（segment 契约不变，几何更密但归属不变）。
- 破坏点击高亮 / 段归属：否（segmentId 量化稳定即可，需单测护栏）。
- 性能风险：弧采样增加点数，gzip 后可控；大项目配合密度治理。
- 视觉收益：**中–高**（该拐弯处成圆角折线、线条柔和，立刻回应用户诉求）。
- 验证：见 §6。
- 一步到位：否——它让线"柔和弯曲"，但还不是真正的"路网/流线"。**适合作为第一个可落地切片。**
- ⚠️ 反模式警告：**不要**走 B 的变体"把 bundle 段从逐段 2 点改成按 RelationshipPath 输出整条连续线再靠 line-join 圆角"——那会让共享段无法独立高亮，与 ADR 0024"RoadSegment 是最小高亮单位"直接冲突，是 prompt 要避免的"底层路网 + 另画漂亮连线"反模式的几何镜像。

### 方案 C —— 大改路由算法（路网级，终态方向）
三个候选子方案：
- **C1 Hierarchical / force-directed edge bundling**：最贴"流线"观感，但经典 HEB 破坏"确定性段归属"（捆绑曲线连续、共享模糊），需改造成"按控制点量化切段"的确定性变体才能保一跳高亮。
- **C2 Corridor / obstacle-aware routing（避让 province 色块）★推荐**：把 file/package province 边界当障碍，路走"街道空隙"，路口/汇合/边界穿越点**天然成 RoadSegment 切分点**——这恰好就是 ADR 0024 决策 2 要求的切分语义，也最贴"对齐真实地图"的北极星（memory `feedback_graph_align_to_map_only`）。代价：路由从 O(V²) Dijkstra 升级到走廊图构建 + 平滑，后端算力上升，需异步预计算 + 持久化（正好补 §2.7 缺口）。
- **C3 Metro-map 八方向 + 固定圆角档**：规整但偏示意图，与"对齐真实地图"北极星有张力（ELK 示意图已被否，metro 同类风险），不推荐。
- ADR 0024 兼容性：需新增"路由算法 ADR"；段归属须在新算法里保住。
- 破坏点击高亮：取决于实现，C2 的天然切分点最易保。
- 性能风险：高，必须异步 + 落库 Map Road Artifact。
- 视觉收益：**高**。
- 一步到位：否——必须独立 P 级任务 + 新 ADR，不能塞进这次。

---

## 4. 推荐方案：B（先）→ C2（终态），并先清死代码

**第一步 B（A 级，本轮可落地）**：fillet 复活进活跃路径 + 符号 gate 上徽章圆周 + segmentId 稳定性单测，同时清三处死代码（fileRouter/fillet 要么复活进活跃路径要么删、FocusSubgraph 客户端织线删、focus-edge 死层删）。一个切片内让"该拐弯处拐弯、线条柔和"立刻见效。

**第二步 C2（P 级，独立任务 + 新 ADR）**：obstacle-aware corridor routing 作终态，配套 Map Road Artifact 落库。

逐类如何保持统一 Road Network：
- **公共主路 highway**：gate→gate 直线 → 沿社区 backbone 加轻曲率（Catmull-Rom 过控制点）或至少 fillet 化。
- **支路 street/local**：`routeAlongBackbone` 折线 → fillet 圆角。
- **接入桩 stub**：符号/文件中心→gate 接驳段，gate 移到圆周/边界，`stub` 恒细（已有机制，map_router.go:189-190、style.ts:188-190）。
- **文件内边 intra**：gate=center → gate=圆周接驳点 + fillet。
- **跨文件边 cross**：沿 backbone + fillet。
- **跨 package 边**：highway 曲率。

点击高亮如何保住：fillet/曲率只增密折线点、不改"段归属"契约——`relEdge.segmentIds` 仍由 `roadSegmentIDsForPolyline` 按量化端点生成，前端 `collectSymbolRoads`→`setRoadHighlight` 逻辑零改动。

后端产物结构是否需升级：B 阶段**不需**（现 GeoJSON 够）；C 阶段**需要**（见 §5）。
前端 MapLibre 图层如何调整：B 阶段几乎不动（线本身变弯，图层不变）；可顺手给多点折线层补 `line-join:round` 实效（fillet 后折线有内部拐点了），并清死图层。

---

## 5. 数据契约建议

**当前已隐式具备** prompt 草拟的两个结构：
- RoadSegment ≈ bundle feature：已有 `segmentId / roadSegmentId / geometry / roadClass(scope) / flow / domRel / dir / stub`。**缺**：显式 source/target endpoint refs；"切分原因"标注（交叉/汇合/边界穿越/LOD 接入——当前切分只发生在"折线逐段"层面，不是 ADR 0024 要求的**语义切分**）。
- RelationshipPath ≈ relEdge feature：已有 `pathId / relType / source(symbol) / target(symbol) / segmentIds`。**缺**：显式 `sourceFileId / targetFileId`；`direction` 现落在 bundle 的 `dir` 而非 path 上。

**最大缺口**：**Map Road Artifact 未持久化**（ADR 0024 决策 8）——现为 read-time 派生 + 内存缓存，未落库 `RoadSegment[]/RelationshipPath[]/实体索引`。

建议：B 阶段维持现 GeoJSON；**C 阶段把上述两结构提升为显式落库产物**（补 endpoint refs、切分原因、file 级字段、direction 归 path），并实现 Map Road Artifact 随分析版本持久化。

---

## 6. 验证方案

- **后端单测**：
  - 几何确定性：同输入两次 `buildMapGeoJSON` body 字节一致（护 ETag/304）。
  - segmentId 稳定性：新增"含拐点的 fillet 路由" fixture，断言 fillet 后两次输出 `segmentIds` 相同，且两条共享中段的路径在该段拿到**同一** segmentId。
  - 路径归属完整性：断言每条 relEdge 的 `segmentIds` 都能在对应 scope 的 bundle features 里命中。
  - **修单测假信心**：把测 `fileRouter`/`filletPolyline` 死代码的用例改为测活跃路径（symbolBackbone + 复活的 fillet），否则继续给死代码盖绿。
- **前端 style contract test**：断言 bundle 层存在且 highlight 层默认 filter=`__nofocus__`；断言无活跃 `focus-edge-line` / `FocusSubgraph`（防回归）。
- **Playwright/Puppeteer（用 `frontend-verify` skill，打真实 :3000，不模拟）**：
  - 三档 zoom 截图：默认（highway/territory）、中景（street/local）、深 LOD（bundle）。
  - 点一个 symbol，断言只高亮一跳段（量高亮 feature 数 = 该符号一跳 segmentIds 数）。
  - **Golden symptom**：`api/project/handler.go` 这类不规则 province 的符号边截图——曲率可见、线不穿徽章心、不穿色块。fillet 前后对比 + 密度对比作基准。

---

## 7. ADR / 文档建议

- **ADR 0024**：**不改**（数据契约不变）；仅在"后果/落地现状"补一句"Map Road Artifact 持久化仍 pending，现为 read-time 派生 + 内存缓存"。
- **新增 ADR 0026「Road Geometry / Edge Bundling Algorithm」**：记录**不可逆决策**——(1) 活跃路径必须几何级平滑（fillet/spline），不依赖 `line-join`；(2) 符号级 gate 落徽章圆周而非中心；(3) 终态算法选型（建议 corridor obstacle-aware，理由=贴地图北极星 + 天然 segment 切分）；(4) RoadSegment 显式切分语义（交叉/汇合/边界/LOD）；(5) Map Road Artifact 落库时机；(6) 明确否决"按 path 输出整条连续线"反模式。
- **CONTEXT.md**：补 `Road Geometry / Stub / Gate / Corridor` 术语。
- **新任务文档**：B 切片一个 A 级 task；C2 终态一个 P 级 task（动产物结构 + 落库 + 异步预计算，走高风险附加要求）。

---

## 给 Codex 的下一步落点（最小可执行）

1. **先删死代码再动手**（避免在死代码上盖绿）：清 `FocusSubgraph` 客户端织线 + `focus-edge-*` 死层 + 决定 `fileRouter`/`fillet` 是复活还是删。
2. **B 切片三件套**：fillet 复活进 `routeAlongBackbone` 下游、`pointsToBackbone` gate 上圆周、segmentId 稳定性单测。一个 commit 内见"线会拐弯且柔和"。
3. **C2 立项**：另开 P 级任务写 ADR 0026 + corridor 路由 + Map Road Artifact 落库。
