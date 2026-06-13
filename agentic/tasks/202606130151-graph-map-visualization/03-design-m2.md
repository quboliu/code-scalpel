# 03 设计（M2 切片：MapLibre 真地图渲染）

对应 ADR 0023 修订三。**只读 M1 固化几何**，MapLibre GL JS 渲染。不重算布局、不碰 live 栈。

## 1. 第一性目标

布局是地基、UI 读几何换皮。M2 = 把 Neo4j 固化的世界坐标/区域/边投影成 GeoJSON（lng/lat），交给开源地图引擎 MapLibre 渲染——缩放/平移/标签碰撞/LOD 全部由引擎免费提供，不自研。

## 2. 后端 GeoJSON 端点

### 2.1 几何读取（复用，不重写）

Neo4j 固化布局回读复用既有 `readExistingLayout` 逻辑——它已读全部节点 + `LayoutCommunity`（bounds）+ `LayoutEdgeRoute`，重建 `*layout.Result`。重构：抽出 `readLayoutByVersion(ctx, projectID, version)` 私有方法，`readExistingLayout` 与新公有方法 `ReadLayoutGeometry(ctx, projectID) (*layout.Result, string, error)`（返回 result + version）共用，零重复、零功能丢失。

### 2.2 投影（世界坐标 → 经纬度）

参考 anvaka/map-of-github：把世界 bbox 线性映射到一个小经纬度窗口，居中于 (lng=0, lat=0)，x/y 同一缩放保宽高比，Y 翻转（世界 Y 向下 → lat 向上）。

- 世界 bbox = 全部 `Community.Bounds` 的并集（楼 ⊂ 区，故区 bounds 覆盖全图；空 communities 时退化用楼 rect）。
- `cx=(minX+maxX)/2, cy=(minY+maxY)/2`；`W=maxX-minX, H=maxY-minY`；`scale = TARGET_SPAN_DEG / max(W,H)`，`TARGET_SPAN_DEG=20`（较大轴恒占 20°，|lat|≤10°，Mercator 失真 sec(10°)=1.015 可忽略；worldZoom≈5，留足拉近余量）。
- `lng(x)=(x-cx)*scale`；`lat(y)=-(y-cy)*scale`。
- 矩形 4 角线性投影后仍为矩形（仿射），故区/楼 rect → 闭合 Polygon。

### 2.3 GeoJSON 契约

`GET /api/v1/projects/:id/graph/map/geojson`（鉴权同 manifest/tiles，`loadAccessibleProject` owner/public；无地图返回 404 `Map not available`；ETag = version+geojson）。响应 `application/geo+json`，单一 FeatureCollection：

```
FeatureCollection {
  bbox: [minLng, minLat, maxLng, maxLat],          // 投影后世界范围，前端 fitBounds
  properties: {
    layoutVersion, targetSpanDeg, scale,
    world: { minX, minY, maxX, maxY },             // 原始世界 bbox（诊断）
    counts: { districts, buildings, edges }
  },
  features: [
    // 区 district（楼所属城区，level0）
    { type:Feature, id:"district:<communityId>", geometry:Polygon[5点 闭合],
      properties:{ kind:"district", communityId, label:<主导包>, colorIndex:0..9,
                   level:0, fileCount, nodeCount } },
    // 区标签锚点 districtLabel（tab 定位在区左上角）
    { type:Feature, id:"districtLabel:<communityId>", geometry:Point[lng,lat],
      properties:{ kind:"districtLabel", communityId, label:<主导包>, colorIndex, fileCount } },
    // 楼 building（文件，level2）
    { type:Feature, id:"building:<fileId>", geometry:Polygon[5点 街区 rect],
      properties:{ kind:"building", fileId, name:<basename>, packageId, communityId,
                   colorIndex, level:2, areaTier } },
    // 边 edge（M1 直线，LineString）
    { type:Feature, id:"edge:<src>|<tgt>|<class>", geometry:LineString[≥2点],
      properties:{ kind:"edge", semanticClass, crossCommunity, weight, source, target } }
  ]
}
```

- **level 过滤**：楼只取 `Level==LevelFile(2)`；level3 符号、level0 包节点不进 buildings（区来自 `LayoutCommunity`，不来自包节点）。`readExistingLayout` 按 `n.layout_version=$version` 已排除旧版 stale level3；再以 `Level==2` 双重过滤。:Deleted 由 reader `WHERE NOT n:Deleted` + layout 层兜底排除。
- **主导包标签**：`readExistingLayout` 的 `Community.PackageIDs` 退化字典序，不可信。改为在 service 层从 level2 楼节点按 `communityId` 分组、统计 `packageId` 出现次数，取众数为 `label`（M1 内存产物同口径，恢复主导性，tie 取字典序最小）。`fileCount` = 该社区 level2 楼数。
- **colorIndex**：`fnv(communityId) % 10`（与前端调色板对齐，稳定同色）。
- **楼 geometry**：优先 `FileBlock.Rect`（M1 已存 block_x/y/w/h）；缺失则以楼点为中心造统一卡片 rect（FileWidth/FileHeight 默认）。
- **basename**：`path.Base(FilePath)`，空则用节点 name / id 尾段。

### 2.4 接线

- `pkg/graph/neo4j/layout.go`：抽 `readLayoutByVersion` + 加公有 `ReadLayoutGeometry`。
- `pkg/api/graph/map_tiles.go`（或新 `map_geojson.go`）：`Service.GetMapGeoJSON(ctx, projectID, userID) ([]byte, string, error)` + `Handler.GetMapGeoJSONHandler`。投影 + GeoJSON 组装在 service（纯函数，可测）。
- `handler.go`：注册 `projects.GET("/:id/graph/map/geojson", h.GetMapGeoJSONHandler)`。
- 单测：投影数学、level 过滤、主导包众数、features 计数、空地图 404；handler 鉴权（401/400/404）。GeoJSON 组装用纯 `*layout.Result` fixture（不连 Neo4j）。

## 3. 前端 MapLibre 渲染

### 3.1 依赖

- 加 `maplibre-gl@^5`（最新 5.24.0）。删 `@deck.gl/{core,extensions,layers,react}`（仅此路由用，全仓 grep 确认）。`protobufjs` + `src/lib/map/proto/*` 留 dormant（后端瓦片端点仍在，避免过度牵连）。

### 3.2 文件

- `page.tsx`：改 `dynamic(() => import('./_map/MapLibreView'), {ssr:false})`（MapLibre 需 DOM/WebGL，禁 SSR）。
- 新 `_map/MapLibreView.tsx`：MapLibre 地图 + GeoJSON source + 样式图层 + 交互。
- 新 `_map/lib/geojsonApi.ts`：`fetchMapGeoJSON(projectId, signal)` → 打 `/graph/map/geojson`，Bearer token（复用 `localStorage.getItem('token')` + `resolveApiBase()`），404 抛 `MapNotReadyError`。
- 新 `_map/lib/style.ts`：构建 MapLibre style（背景亮色 + glyphs URL）+ 图层定义 + 调色板（移植 colors.ts 的 10 档 tint/语义边色为 hex）。
- 删 deck.gl：`MapGraphView.tsx` + `_map/lib/{mapApi,decode,layers,colors,aggregate,geometry,lod,cells,tileCache,types}.ts` + `_map/hooks/useFpsMeter.ts`。

### 3.3 MapLibre style 图层映射

- **base style**：`version:8`，`glyphs: NEXT_PUBLIC_MAP_GLYPHS_URL || 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf'`（可配置自托管 follow-up），`sources:{}`，layers:[background 亮色 `#f8fafc`]。无 basemap 瓦片（只渲我们的数据）。
- GeoJSON source `map`（fetch 后 setData）。
- 图层（z 序 + LOD）：

| 图层 | 类型 | filter | 关键样式 | LOD（zoom） |
| --- | --- | --- | --- | --- |
| district-fill | fill | kind=district | fill-color=palette[colorIndex].accent，opacity 0.10→0.16（zoom interp） | minzoom 0 |
| district-outline | line | kind=district | line-color=accent，width 1→2 | minzoom 0 |
| edge | line | kind=edge | line-color=semantic match，width 0.4→1.6 interp，opacity 0.5；crossCommunity 灰 | minzoom worldZoom+1 |
| building-fill | fill | kind=building | fill-color 白 `#ffffff` | minzoom worldZoom+2 |
| building-outline | line | kind=building | line-color slate-200 `#e2e8f0`，width 0.4→1 | minzoom worldZoom+2 |
| building-label | symbol | kind=building | text-field name，text-size 9→13，**text-allow-overlap=false**（原生碰撞），text-color slate-700，halo 白 | minzoom worldZoom+3 |
| district-label | symbol | kind=districtLabel | text-field label，text-anchor top-left，text-size 11→16，**allow-overlap=false**，text-color accent 深，halo 白 2px（tab 观感） | minzoom 0 |

- **worldZoom**：`map.on('load')` 内 `map.cameraForBounds(bbox,{padding:60})` 取 zoom；`map.jumpTo(cam)` 定位世界视图；按 `round(worldZoom)+offset` 设各楼/边/文件名 minzoom（自适应任意项目规模）。
- **LOD 语义**：拉远（≈worldZoom）只见 district-fill/outline + district-label（包名）；拉近（+2/+3）渐显 edge、building、文件名。文件名碰撞由 MapLibre 原生 `text-allow-overlap:false` 自动剔除，不重叠。
- **交互**：缩放/平移 MapLibre 自带（dragPan/scrollZoom）；NavigationControl（缩放按钮，左下/右上亮色）；点击楼/区 → popup 或高亮（M2 做 hover/click 高亮 feature-state 描边 amber，详情面板留简）。
- **亮色基调**：背景 slate-50、区淡 tint、楼纯白、文字 slate-700/900。黑色只上组件不上底。

### 3.4 退役处理

- deck.gl 渲染器 + deck 专属 lib 删除（替换完成、对等）。
- deck.gl npm 依赖删除（仅此路由用）。
- 后端 protobuf 瓦片产线（produceTiles）+ `/map/manifest`、`/map/tiles` 端点 + `src/lib/map/proto/*` + protobufjs：**留 dormant**（与 layout_rebuild 链耦合，删会破坏方案二异步链；前端不再消费）。05 交付记录。

## 4. 兼容性 / 回滚 / 三高

- 兼容：新增端点 additive、只读、复用鉴权；不动 DB schema / 不动布局产线（只读）。
- 回滚：隔离分支 revert 即可；主栈不受影响（不碰 live 栈）。
- 高性能：GeoJSON 一次性发（dogfood ~500 楼 + 数千边，几 MB）；MapLibre WebGL 渲染 + 原生 LOD/碰撞。大图矢量瓦片化 follow-up。
- 高可用：端点无地图返回 404（前端引导 rebuild）；reader fail-closed 报错不静默。
- 确定性：colorIndex 稳定哈希；GeoJSON feature 按 id 排序输出。

## 5. 留给后续 / Fable

- M3：边升级路网/高速/bundling，GeoJSON edge 的 points 换 M3 几何即可（图层不变）。
- 自托管 glyphs（去掉 demotiles 外链）、矢量瓦片化（大图）、点击详情面板。
- Fable live 对照点见 05。
