# 05 交付（M2 切片：MapLibre 真地图渲染）

对应 ADR 0023 **修订三（最终架构）**第二刀。**只读 M1 固化几何**，用开源地图引擎 MapLibre GL JS 把当前干净布局渲成一张能缩放/平移、区有名字、楼有文件名、标签不打架的真地图。绝不重算布局、绝不碰 live docker 栈。

## 闭环结论：代码侧已闭环，待 Fable live 视觉验收

后端 GeoJSON 端点 + 前端 MapLibre 渲染全线打通：后端从 Neo4j 固化布局产 lng/lat GeoJSON（区=Polygon、楼=Polygon、边=LineString），前端用 MapLibre 原生缩放/平移/标签碰撞/zoom-based LOD 渲染，deck.gl + 前端 protobuf 瓦片退役。Go build/vet/test + 前端 build/vitest/lint 全绿。MapLibre 实际像素观感（亮色、tab、文件卡、标签不重叠、缩放平移流畅）须部署后由 Fable 截图验收（本切片守隔离纪律不碰 live 栈）。

## 分支 / commit

- 分支：`feat/graph-map-m2-maplibre`
- commit：见本仓（task footer `202606130151-graph-map-visualization`）

## 变更说明

### 后端（GeoJSON 端点）

- `pkg/graph/neo4j/layout.go`：抽出 `readLayoutByVersion(ctx, projectID, version)`，新增公有 `ReadLayoutGeometry(ctx, projectID) (*layout.Result, string, error)`（返回固化几何 + 版本号）；`readExistingLayout` 改为 `ReadLayoutGeometry` 的薄封装——**零重复、零行为变更**（增量链复用不受影响）。
- `pkg/api/graph/map_geojson.go`（新增）：`Service.GetMapGeoJSON`（鉴权 `loadAccessibleProject` owner/public）+ `Handler.GetMapGeoJSONHandler`（ETag）+ 纯函数 `buildMapGeoJSON`/`computeProjection`/`dominantPackage`/`colorIndex`/`baseName`。
- `pkg/api/graph/handler.go`：注册 `GET /:id/graph/map/geojson`。
- `pkg/api/graph/map_geojson_test.go`（新增）：契约 + 投影 + 主导包众数单测。

### 前端（MapLibre 渲染，取代 deck.gl）

- 新增 `_map/MapLibreView.tsx`（MapLibre 地图 + GeoJSON source + 图层 + 交互）、`_map/lib/geojsonApi.ts`（取数 + Bearer）、`_map/lib/style.ts`（亮色 style + 图层 + 调色板移植）。
- `page.tsx`：`dynamic(import('./_map/MapLibreView'), {ssr:false})`，亮色 loading。
- `package.json`：+`maplibre-gl@^5.24.0`；−`@deck.gl/{core,extensions,layers,react}`、−`protobufjs`、−`protobufjs-cli`。

## GeoJSON 端点契约

`GET /api/v1/projects/:id/graph/map/geojson`（owner/public；无地图 404；ETag=version+geojson；`application/geo+json`）。单一 FeatureCollection：

- 顶层 `bbox=[minLng,minLat,maxLng,maxLat]`（投影后世界范围，前端 fitBounds）；`properties.{layoutVersion,targetSpanDeg,scale,world,counts}`。
- features（按 kind）：
  - **district**（Polygon，区=社区 bounds 矩形）：`{kind,communityId,label(主导包),colorIndex,level:0,fileCount,nodeCount}`
  - **districtLabel**（Point，bounds 左上角 tab 锚点）：`{kind,communityId,label,colorIndex,fileCount}`
  - **building**（Polygon，楼=文件街区 rect，**只取 level2**）：`{kind,fileId,name(basename),packageId,communityId,colorIndex,level:2,areaTier}`
  - **edge**（LineString，M1 直线）：`{kind,semanticClass,crossCommunity,weight,source,target}`
- **level 过滤**：楼只取 `Level==2`（排除 level3 stale 符号 + level0 包）；reader `WHERE NOT n:Deleted` + 最新 `layout_version` 双重防 stale。
- **主导包**：从 level2 楼节点按 community 统计包众数（tie 字典序最小）——修正 `readExistingLayout` 字典序退化。

## 世界坐标 → 经纬度投影做法

参考 anvaka/map-of-github：世界 bbox（社区 bounds ∪ 街区 ∪ 边点）线性映射到经纬度小窗口，居中 (lng=0,lat=0)，x/y 同缩放保宽高比，Y 翻转（世界 Y 向下→lat 向上）。`scale=targetSpanDeg/max(W,H)`，`targetSpanDeg=20`（较大轴恒占 20°→|lat|≤10°，Mercator 失真 sec(10°)=1.015 可忽略；worldZoom≈5 留足拉近余量）。矩形 4 角线性投影后仍为矩形。

## MapLibre style 图层映射（区/楼/边/标签/LOD zoom 区间）

worldZoom = `cameraForBounds(bbox)` 实测取，相对设 minzoom（自适应项目规模）。

| 图层 | 类型 | filter | 关键样式 | minzoom |
| --- | --- | --- | --- | --- |
| district-fill | fill | district | colorIndex→调色板，opacity 0.16→0.08 | 0 |
| district-outline | line | district | accent 色，width 0.8→2.2，opacity 0.55 | 0 |
| edge | line | edge | semanticClass 着色（跨区灰），width 0.4→1.6，opacity 0.5 | wz+1 |
| building-fill | fill | building | 白 #ffffff opacity 0.96 | wz+2 |
| building-outline | line | building | slate-200 #e2e8f0，width 0.3→1.2 | wz+2 |
| building-label | symbol | building | name，size 9→13，**text-allow-overlap=false**（原生碰撞），slate-700 + 白 halo，areaTier 优先 | wz+3 |
| district-label | symbol | districtLabel | label，top-left 锚 tab，size 11→17，allow-overlap=false，slate-800 + 白 halo 2px | 0 |

LOD 语义：拉远（≈wz）只见区填充/轮廓 + 包名 tab；拉近渐显 边→楼→文件名；文件名碰撞由 MapLibre 原生剔除，永不重叠。背景 slate-50 亮底，无底图瓦片。

## deck.gl / R2 退役处理

- **删**：deck.gl 渲染器 `MapGraphView.tsx` + `_map/lib/{mapApi,decode,layers,colors,aggregate,geometry,lod,cells,tileCache,types}.ts` + `_map/hooks/useFpsMeter.ts` + 4 个 deck 瓦片/LOD 测试（`src/__tests__/graph-map/*`）+ 前端 proto 消费 `src/lib/map/proto/*`；npm 依赖 `@deck.gl/*`、`protobufjs`、`protobufjs-cli`。
- **留 dormant（不删）**：后端瓦片产线 `produceTiles` + `/graph/map/manifest`、`/graph/map/tiles` 端点 + `pkg/graph/maptile` + `proto/map/v1`。理由：与方案二 `layout_rebuild` 异步链耦合（`WriteLayout` 后产瓦片），删会破坏布局产线；前端已不消费。
- 布局产线（方案二 layout_rebuild、M1 力导向固化）完全未动——M2 只读不写。

## 新增依赖

- `maplibre-gl@^5.24.0`（开源地图引擎，缩放/平移/标签碰撞/LOD 自带）。`@types/geojson` 经 maplibre-gl 传递依赖引入。

## 验证（原文摘要）

后端：`go build ./...`=0、`go vet`=0、`go build ./cmd/...`=0、`go test ./pkg/api/graph/... ./pkg/graph/layout/... ./pkg/graph/neo4j/...`=ok（含新契约测试）。
前端：`npm install`=0（maplibre 5.24.0 入、deck prune）、`npm run build`=0（map 路由编译）、`npm test`=154 全绿、`npm run lint`=0（新文件零告警）。
glyphs：demotiles `Noto Sans Regular/Bold` HTTP 200 + CORS `*`。
详见 `04-verification-m2.md`。

## 自评风险

1. **glyphs 走 demotiles 公共外链**：默认依赖外部 CDN（已验 200 + CORS *）。自托管字体（去外链）是 config-only follow-up（`NEXT_PUBLIC_MAP_GLYPHS_URL`）。离线/内网部署须自托管。
2. **GeoJSON 直发**：dogfood 小图（~500 楼 + 数千边）几 MB 可接受；redis 量级须矢量瓦片化（Tippecanoe/MVT），是已知 follow-up，本切片未做。
3. **LOD 偏移为经验值**（楼 wz+2、文件名 wz+3）：世界视图只见区 + 包名，需拉近 2 级见楼。若 Fable 觉得过激，是 `style.ts` 单行偏移微调，不动几何/契约。
4. **边 type 类未画虚线**：MapLibre dasharray 非数据驱动，M2 统一实线（颜色区分语义），虚线变体留 M3 道路层。
5. **未做 live 视觉验收**（隔离纪律）：MapLibre 实际像素观感待 Fable 部署后截图。

## 留给 Fable 的 live 验收对照点

部署后打开 `/codesets/[id]/graph/map`（项目须已 layout rebuild，否则页面提示「地图尚未生成」）：

1. **MapLibre 地图**：亮色底（slate-50），可滚轮缩放、拖拽平移、左下角缩放按钮（NavigationControl），流畅。
2. **世界视图（初始 fitBounds）**：见彩色城区（区块，淡 tint 填充 + 描边）+ 每区左上角**包名 tab 标签**（如 `pkg/api/graph`、`internal/bootstrap`），标签互不重叠。**此时不应见文件卡/文件名**（LOD 拉远只见区）。
3. **拉近 2 级**：城区内渐显**白色文件卡片**（楼），卡片上是**文件名**（basename，如 `service.go`、`handler.go`）；文件名**互不重叠**（MapLibre 原生碰撞剔除，拉得越近显得越多）。
4. **区与区/文件间**：见细线（边/道路，语义类着色，跨区灰）。
5. **点击文件卡**：弹出 popup 显示文件名 + 包名（亮色卡片）。
6. **亮色基调**：通篇亮调，黑色只在文字/组件，无暗底。
7. **对照参考图** `图谱可视化设计探索/图样式/map.png`：容器有名字、内部白卡片、留白——观感方向应一致（精修卡片样式/边路网是 M3）。

若标签全不显示：检查 glyphs 是否可达（部署环境能否访问 demotiles 或配置了 `NEXT_PUBLIC_MAP_GLYPHS_URL`）。

## 留给后续切片

- **M3 道路层**：edge 的 LineString points 升级正交/曲线路网 + 社区间高速 + bundling + LOD 道路密度（图层定义不变，只换几何源）。
- 自托管 glyphs；大图矢量瓦片化；点击详情面板深化；卡片精致样式对齐参考图。
