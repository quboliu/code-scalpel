# 02 现状分析

## 文档信息

- Task ID: 202606170242-maplibre-cards-renderer
- 需求标题: 将 Cards Graph 迁移到 MapLibre renderer
- 日期: 2026-06-17
- 负责人: Codex

## 1. 当前实现位置

- `/codesets/[id]/graph/page.tsx` 负责 graph 顶层 dispatcher，缺省和 `view=map` 进入 MapLibre，`view=cards` 进入 CardsGraphPage。
- `cards/CardsGraphPage.tsx` 负责读取 MapLibre GeoJSON、构建 `CardsGraphModel` 和 `CardsProjection`。
- `cards/components/CardsGraphView.tsx` 当前同时承担 toolbar、搜索、DOM camera、DOM renderer 和 File Card 选中。
- `cards/lib/cardsModel.ts` 从地图 GeoJSON 生成 package/file/symbol/relation 语义模型。
- `cards/lib/cardsProjection.ts` 做 package-first View Projection，输出 package/file 的屏幕坐标和尺寸。
- `map/_map/MapLibreView.tsx` 是默认地图 renderer，使用 MapLibre camera、source、layers、hit-test 和 UI overlay。
- `map/_map/lib/style.ts` 定义默认地图的 MapLibre style 和 layer 构造。

## 2. 关键路径

Cards 当前路径：

1. fetch `/graph/map/geojson`
2. `buildCardsGraphModel(data)`
3. `projectCardsGraph(model)`
4. `CardsGraphView` 将 projection 绝对定位成 DOM package 容器和 file card
5. wheel 事件手工更新 camera ref、sizer 尺寸、CSS transform 和 scroll position

Map 当前路径：

1. fetch `/graph/map/geojson`
2. `new MapLibreMap(...)`
3. `map.addSource(SOURCE_ID, data)`
4. `buildLayers(fitZoom)` 添加 fill/line/symbol layers
5. MapLibre 接管 camera、wheel/touch、drag、collision 和 feature hit-test

## 3. 已知证据

- 真实 3002 对比：`/graph` 和 `/graph?view=map` 都是 MapLibre canvas。
- 真实 3002 对比：`/graph?view=cards` 是 DOM renderer，dogfood 页面有 `483` 个 file card、`93` 个 package island、约 `9701` 个 DOM 节点。
- Mac 触控板小步缩放缺陷已修复：80 次 `deltaY=-1` 从 `28%` 变为 `31%`，但仍是 DOM viewport。
- 用户反馈核心不是小 delta 不动，而是手势缩放整体无法达到 MapLibre 的丝滑程度。
- 初版 MapLibre Cards 迁移后，source 中虽然只有 `269` 左右 DOM 节点，但默认概览层级仍把 `483` 个 file body 放进 layer。真实页面密度探测显示概览层级的 file block 中位尺寸约 `11px × 6px`，视觉上接近大量细小文件块堆叠，和 Understand Anything 参考图的大卡片展示目标冲突。
- 用户给出的参考图强调白底卡片、左侧彩色条、标题/统计信息和留白层次。当前 `cards` 如果把 package 域内的 file 细节提前全部铺开，会让 package 域不明显，用户会感知为“所有文件卡片无序堆放在一起”。
- 关系边遗漏证据：`cardsModel.ts` 会解析 `kind === 'relEdge'`，并生成 `model.relations`，同时为 relation 补充 `sourceFileId` / `targetFileId`；但 `cardsMapLibre.ts` 的 `CardsMapKind` 只有 package/file/label/metrics，`buildCardsMapFeatureCollection()` 没有 edge feature，`buildCardsLayers()` 也没有 relation line layer。

## 4. 架构摩擦

从 Module 深度看，`CardsGraphView` 是浅 Module：调用者需要理解 projection 尺寸、zoom/scroll、sizer、transform、过滤、选中和 DOM 命中。删除它后，这些复杂度会散落到任何 Cards 交互里。

MapLibre 是深 Module：调用者提供 source/layer 和少量 camera 操作，就获得缩放、平移、触控板归一化、渲染循环、标签碰撞、LOD 和 hit-test。Cards 继续自建 DOM camera 会重复 MapLibre 已经提供的能力，且后续 Road Highlight 还要再次对齐 MapLibre 路网。

## 5. ADR 约束

- ADR 0023：图谱地图化最终架构是 MapLibre 底盘，缩放/平移/标签碰撞/LOD 交给地图软件。
- ADR 0027：`map` 与 `cards` 是同一 graph 的 Graph View Variant，共享同一事实源和语义世界坐标，只改变表现形态与交互皮肤。
- ADR 0024：路网与点击高亮必须收敛到统一 Road Network / RelationshipPath，不能让 Cards 另起一套边表达。

## 6. 结论

应迁移 `cards` 的主 renderer seam：保留 `cardsModel` 和 `cardsProjection`，新增 `CardsMapLibreView` / `cardsMapStyle` adapter，把 package/file 投影转为 MapLibre layers。旧 DOM renderer 可作为短期 fallback 或删除前的参考实现，但不再作为主画布方向。

迁移后的视觉层级必须同步收敛：默认层级只渲染 package card overview；file body、file label、metrics 按更深 zoom 分阶段显示。否则即使 renderer 已迁到 MapLibre，Cards View Variant 仍会失去自身 UI 价值。

关系边需要作为 Cards MapLibre adapter 的一部分补回。正确层级不是原始 `3180` 条 symbol relation 默认全显示，而是先从 `sourceFileId` / `targetFileId` 聚合成 file-to-file edge，默认不铺满背景，点击 file 后显示 selected file one-hop highlight；基础聚合边只在更深层级弱显示。
