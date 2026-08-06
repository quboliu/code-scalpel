# 05 交付（切片 R3：deck.gl 蓝图样式）

> 状态：代码完成 + tsc 0 error + 前端全量 vitest 172 passed + `npm run build` Compiled successfully（exit 0）。
> 北极星：图谱 UI 面向人类、必须好看、一眼读懂；全面对齐用户参考图（图谱可视化设计探索/图样式/map*.png 建筑蓝图风）。
> 不碰 live docker 栈；**live 浏览器视觉验收留给 Fable**（见第 7 节对照点）。

## 1. 需求与范围

ADR 0023 修订 R / 03-design.md 第五节 R 实施切片 R3：把 R2 一等化的瓦片要素在 deck.gl 内渲染成参考图
那种「建筑蓝图」——淡色容器块 + 图标 tab、白底圆角卡 + 标题副标题、正交圆角箭头边 + 边文案、implements 虚线、
干道 vs 街道、琥珀选中、视口级标签碰撞。**不在 R3**：相机/LOD/瓦片加载（S3 已有，保留不动）；点击高亮三段
路 / 详情面板 / 图例 / minimap（R4）；后端瓦片（R2 已定）；方案二（已合）。选中态描边作为 R4 的基础在本切片做。

## 2. 现状（改前）

- 渲染器 = deck.gl 9.3.4（OrthographicView flipY），S3 已搭 MapGraphView（相机/LOD/瓦片/FPS overlay）。
- R2 把瓦片 proto 一等化为 CardColumns/EdgeColumns/ContainerColumns + LabelSet.kind，decode.ts 解成 typed array；
  为「不改 layers.ts」临时合成了 `trunks`/`communityX...` 兼容别名（types/decode）+ `aggregateRoads` 兼容视图。
- 旧 layers.ts 只画：社区色块（轴对齐矩形）+ 灰干道 PathLayer + 文件矩形 + 灰街道 + 居中文字——「豆腐块 + 灰管道」，
  与参考图差距大。

## 3. 设计落地（每个 deck.gl 层如何映射参考图）

新增 `colors.ts`（集中调色板）+ `geometry.ts`（圆角几何 + 图标图集），重写 `layers.ts` + `aggregate.ts`，
退役兼容视图。

**容器**（buildContainerLayers，低清层永驻、任何档常画）：
- `PolygonLayer` 圆角矩形（geometry.roundedRectXY，半径=min(w,h)×0.04），填充 = `containerTint(id).fill`
  淡色 tint（哈希分配 blue/green/orange/slate/violet… 对齐 api蓝/agent灰/graph绿/web橙），描边 = accent×0.45。
- 左上「图标 tab」：`IconLayer`（图集 `tab-box` 方框精灵，accent 着色，恒定 13px）+ `TextLayer`（`label`，
  白底 pill `background:true` + accent 描边，粗体 12px，左上 pixelOffset 锚定容器角）。tab 恒显（不入碰撞，作兜底导航标签）。
- **`node_count`/`file_count` 刻意未上 tab**：参考图（map*.png）容器 tab 只有「图标 + 名字」、无计数，为「对齐参考图」
  优先于「显示全部字段」，保持 tab 清爽。两计数已在 `containers.{nodeCount,fileCount}` typed array 可取，若用户要可
  一行加成角标（R4 或按需）。

**卡片**（buildCardLayers，z2，fadeOpacity 控换档淡入）：
- 阴影：`SolidPolygonLayer` 画卡面圆角多边形的「偏移暗副本」（translateXY，下/右偏 min(w,h)×0.06/0.02，slate-900 alpha 28）→ 卡片浮起感。
- 白卡：`PolygonLayer` 圆角矩形（半径=min(w,h)×0.14）白填充 + slate-200 细描边；**选中 id = 琥珀描边**（#f59e0b，
  2.5px）+ amber-100 淡填充，走 `updateTriggers[selectedId]` 不重建层；pickable 供 MapGraphView 选中/双击 fly-to。
- 文字：3 个 `TextLayer`——`title`（文件名，粗 700，深 slate-900，左上）/ `subtitle`（包名，灰 slate-500，
  标题下方）/ `badge`（symbolCount，slate-400，右上）。均 SDF、pixels、pixelOffset 锚到卡片角。

**连线**（buildEdgeLayers，区内街道 z2 + 跨区干道 trunk 共用，cross/weight 自动分流）：
- 折线：`PathLayer` 渲染 `geometry.roundedOrthogonalPath(points, cornerRadius)`——把 ELK 直角 bendpoints 的每个
  内拐点替换为二次贝塞尔圆角弧 → 参考图「正交直角 + 圆角拐弯」。端口（points 两端=source/targetPort）天然贴卡片边缘。
- 配色（colors.semanticEdgeColor）：call=teal #12B886（主导）/ data_flow=blue / control_flow=amber /
  structure・import=slate / other=gray；`cross_community` 干道统一灰半透、粗（线宽 ∝ 2+log1p(weight)），区内街道
  细（1+log1p(weight)×0.6）彩。
- implements 虚线：`semantic_class==='type'` 拆到独立 `PathLayer` + `PathStyleExtension({dash:true})` getDashArray[6,4]。
- 箭头：`IconLayer` 落 targetPort，按 `arrow` 枚举（1→/2←/3↓/4↑）选 4 朝向预渲染精灵（**规避 billboard 角度+flipY 歧义**：
  canvas 方向即屏幕方向，与枚举注释「+y↓」一致，无需算 getAngle），恒定 11px，按语义类着色。

**边文案**（buildEdgeLabelLayers，z2）：`TextLayer` 取瓦片 LabelSet `kind==2`（calls/imports/implements）贴线中点
（后端预布点），白底 pill，碰撞优先级最低。卡片标题走 `cards.title`、容器名走 `containers.label`，故 LabelSet 只用 kind=2。

**标签碰撞**（视口级消解）：所有文字层（卡片标题/副标题/角标 + 边文案）共享一个 `CollisionFilterExtension`
碰撞组 `map-labels`，按 `getCollisionPriority` 裁剪重叠——容器 tab(恒显) > 标题600 > 副标题400 > 角标300 > 边文案200。
选 deck.gl 原生 GPU 碰撞过滤而非手写 JS GridIndex 的理由见第 6 节。

**配色**（colors.ts 集中）：亮调基底（黑只上组件不上底）；容器淡 tint、纯白卡、琥珀高亮 #f59e0b、teal 边 #12B886、
灰干道/街道，对标 Vercel/Stripe 亮模式清爽留白。

## 4. 圆角 + 阴影方案与理由

deck.gl 无原生圆角矩形 / 投影。**选 PolygonLayer 圆角顶点近似 + SolidPolygonLayer 偏移暗多边形做阴影，弃 IconLayer SDF**：
- 卡片宽高比任意（文件大小不一）→ 单张 SDF / 9-slice icon 无法无畸变表达任意圆角矩形；
- 顶点圆角是矢量、随缩放保持清晰，无需贴图资产管线；
- 阴影 = 同形偏移、低 alpha 多边形，廉价且读感为「浮起」；
- 每卡顶点数 ≈ 4 角×3 段 + 4 ≈ 16，仅数据版本变更时生成一次（WeakMap 按瓦片缓存，平移只拼接），非每帧。

## 5. 验证

| 项 | 命令 | 结果 |
| --- | --- | --- |
| 类型检查 | `npx tsc --noEmit -p tsconfig.json` | 0 error（改前基线 1 处既存，已随 tileCache.test.ts 修复清零） |
| 地图前端单测 | `npx vitest run src/__tests__/graph-map` | 18 passed（cells/lod/tileCache/decode） |
| 前端全量回归 | `npx vitest run` | 172 passed（30 files） |
| 生产构建 | `cd web/app && npm run build` | ✓ Compiled successfully；Linting and checking validity of types 通过；34 静态页生成；exit 0；graph/map 路由 1.47kB/93kB |

无 ground truth → 正确性 = 自洽（聚合列等长 + offset 切折线对账）+ 重构行为保持（decode 契约测试 +
aggregate 一等聚合断言 + MapGraphView 相机/LOD/瓦片/FPS 不动）。**视觉好看是 live 主观验收，由 Fable 在浏览器判定**（第 7 节）。

## 6. 退役的 R2 兼容视图

- types.ts：删 `AggEdge` 接口 + `LowClarityLayer.{communityId,communityX,communityY,communityW,communityH,communityNodeCount,trunks}` 别名，
  收敛为 `{containers, edgeColumns}`。
- decode.ts：删 `splitEdges()`/`edgeWidth()` + toLowClarity 的别名合成。
- aggregate.ts：删 `FileBlockSet`/`RoadSet`/`LabelSetAgg` + `aggregateFileBlocks`/`aggregateRoads`/`aggregateLabels`，
  换 `CardAgg`/`EdgeAgg`/`EdgeLabelAgg` + `aggregateCards`/`aggregateEdges`/`edgesFromColumns`/`aggregateEdgeLabels`。
- 全链一等列式直消费，无垫片残留。

**标签碰撞选型**：任务原描述「Mapbox GridIndex 式屏幕网格占位」是目标行为；落地用 deck.gl 原生
`CollisionFilterExtension`（同族技术：屏幕空间碰撞、放不下按优先级跳过）。理由——GPU 每帧裁剪、缩放/平移自动重算、
**零 per-frame JS、不重建 TextLayer 数据**（手写 JS GridIndex 须在相机变化时重跑 + 重建文字层，pan 时易抖），
更符合三高（交互 <16ms）。代价=GPU 一遍碰撞 pass + 该扩展是本切片唯一无法 build 期验证项（见第 7、8 节）。

## 7. 留给 Fable 的 live 视觉验收对照点（打开 /codesets/[id]/graph/map）

1. **容器**：看到淡色块（不同社区不同 tint）+ 左上「图标盒 + 名字 pill」tab，块间大留白。
2. **卡片**：白底圆角卡 + 轻投影；粗体文件名 + 灰色副标题；右上 symbolCount 角标。
3. **连线**：正交直角 + **圆角拐弯**折线 + 箭头指向 target；端口贴卡片边缘（非从中心出）；teal 主色。
4. **虚线**：implements（type 类）边走虚线，区别于实线。
5. **干道 vs 街道**：跨社区边粗、灰、半透（干道）；区内边细、彩（街道）。
6. **边文案**：线上中点有 calls/imports 等小字白底 pill。
7. **选中**：点卡片 → 琥珀描边 + 淡黄填充；空白取消；双击卡片 fly-to。
8. **标签碰撞**：缩小（z2 边缘）时密集标签自动隐藏、放大渐显，不糊成一团（**重点验**：若标签全不显示或永远重叠，
   CollisionFilterExtension 需调参——兜底是去掉该扩展仍渲染全部标签，容器 tab 已设为恒显作为最低保障）。
9. **箭头朝向**：箭头指「进」target 卡片（**次重点验**：若朝向反/错，是 4 朝向精灵与 flipY 的映射问题，
   改 geometry.ts triangle 方向或 ARROW_ICON_BY_DIR 映射即可，一处改动）。
10. **回归**：缩放/平移流畅（FPS overlay Shift+F），换档淡入淡出、平移不空白、相机/LOD 照常。

## 8. 风险自评

- **CollisionFilterExtension live 行为**（中）：GPU 碰撞过滤在 OrthographicView 下的实际裁剪效果只能 live 验；
  最坏情况（全隐藏）兜底=容器 tab 恒显 + 可去扩展回退到全量标签。已列为 Fable 重点验。
- **箭头朝向 flipY 映射**（低-中）：用 4 朝向预渲染精灵规避了 getAngle 歧义，但精灵方向↔屏幕方向的最终正确性需 live 确认；
  错则一处改。
- **大视口几何生成成本**（低）：圆角卡片/折线在数据版本变更时生成；已用 WeakMap 按瓦片缓存（瓦片不可变），平移只做数组拼接，
  非每帧、非每选中。超巨视口若仍偏重，可进一步降圆角采样段数或瓦片级预生成（backlog）。
- **文字溢出卡片**（低）：长文件名未按卡宽截断（TextLayer 无原生按宽截断）；当前靠碰撞控密度，溢出为视觉小瑕，
  可后续加 maxWidth/wordBreak（backlog）。
- **container tab 世界锚点 + 像素尺寸**：tab 文字/图标恒定 px、锚于容器世界角，缩放时位置稳定但不随容器放大——
  标准地图标签行为，刻意选择。

## 9. 闭环结论

R3 代码完成并通过 tsc(0)/vitest(172)/build(exit 0) 三道 build 期门禁；按参考图 5 要素逐一落地 deck.gl 层并集中配色。
**「好看」属 live 主观验收，须 Fable 按第 7 节对照点在浏览器判定后才算 R3 真闭环**；本交付为 build 期证据档 + 渲染映射说明。
两处 live-only 风险（标签碰撞、箭头朝向）已标注重点验 + 兜底/改动点。R4 接续：点击高亮三段路、图例、minimap、D10 闸门重跑。
