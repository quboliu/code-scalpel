# 02 现状（M2 切片）

## 后端固化布局（Neo4j，M1 写盘）

`pkg/graph/neo4j/layout.go`：
- `WriteLayout` 把 `layout.Result` 写盘：File/Entity 节点 SET `layout_x/layout_y/community_id/layout_version/layout_affecting_version/layout_level/layout_block_x/layout_block_y/layout_w/layout_h/layout_area_tier`。
- `replaceCommunityAggregates`：`LayoutCommunity` 节点带 `community_id/anchor_x/anchor_y/node_count/internal_weight/external_weight/bounds_x/bounds_y/bounds_w/bounds_h`（**注意：不持久化主导包标签**）；社区间 `LAYOUT_COMMUNITY_EDGE` 带 `community_a/community_b/semantic_class/edge_count`。
- `replaceEdgeRoutes`：`LayoutEdgeRoute` 节点带 `source_id/target_id/semantic_class/cross_community/points(扁平 [x0,y0,...])/source_port_*/target_port_*/arrow/weight/community_a/community_b/corner_radius`。
- `readExistingLayout(ctx, projectID)`（私有，增量链用）：读最新 `layout_version` 的全部节点（含 level0/2/3）+ `LayoutCommunity`（带 bounds）+ `LayoutEdgeRoute`，重建 `*layout.Result`。**社区主导包标签丢失**——经 `packagesByCommunity` set → `sortedMapKeys` 退化为字典序（M1 交付自评风险 4 已记）。
- `latestLayoutCommunityVersion`：取最新版本号。
- level3 stale：旧坏布局残留的 level3 符号有 stale `layout_x`；当前 M1 也会写 level3 符号（定位在文件点）。M2 须**只取 level2 文件 + level0 区**。

`layout.Result`（`pkg/graph/layout/types.go`）：`Nodes map[string]PositionedNode`（带 X/Y/CommunityID/FileID/PackageID/Level）、`Communities []Community`（带 Bounds Rect + AnchorX/Y + NodeCount）、`Blocks []FileBlock`（FileID/CommunityID/PackageID/Rect/AreaTier）、`EdgeRoutes []EdgeRoute`、`Aggregates`、`Stats`。

## 后端 map 端点（现有 R2 瓦片路径）

`pkg/api/graph/map_tiles.go`：
- `Service.GetMapManifest` / `GetMapTiles`：经 `loadAccessibleProject(ctx, projectID, userID)` 鉴权（owner/public），从 `mapTileStore`（PG）读 protobuf 瓦片。
- Handler `GetMapManifestHandler` / `GetMapTilesHandler`：`middleware.GetUserID` + `uuid.Parse(c.Param("id"))` + ETag。
- 路由 `pkg/api/graph/handler.go:680-681`：`/:id/graph/map/manifest`、`/:id/graph/map/tiles`。
- `Service` 结构（`service.go`）持 `neo4jClient *neo4j.Client` + `mapTileStore *maptile.Store`；`loadAccessibleProject` 返回 `(*models.Project, error)`，错误为 `ErrProjectNotFound`/`ErrNotAuthorized`。

瓦片产线 `produceTiles`（`layout.go`）在 `WriteLayout` 后跑，是 `ComputeProjectLayout(Incremental)`（方案二 layout_rebuild 异步链）的一环。**删瓦片会破坏该链**——M2 保留瓦片产线 + 端点为 dormant。

## 前端 graph/map（现有 deck.gl 路径，待替换）

`web/app/src/app/(dashboard)/codesets/[id]/graph/map/`：
- `page.tsx`：`dynamic(() => import('./_map/MapGraphView'), {ssr:false})`。
- `_map/MapGraphView.tsx`（deck.gl OrthographicView + 多 Layer）；`_map/lib/{mapApi,decode,layers,colors,aggregate,geometry,lod,cells,tileCache,types}.ts`；`_map/hooks/useFpsMeter.ts`。
- 取数：`GET /api/v1/projects/{id}/graph/map/manifest` + `/tiles?lod=&cells=`（protobuf）；token 走 `localStorage.getItem('token')` → `Authorization: Bearer`。
- deck.gl 仅此路由使用（全仓 grep 确认）；protobuf 解码 `src/lib/map/proto/tile.{js,d.ts}`。
- 调色板 `_map/lib/colors.ts`：10 档容器淡 tint（fill + accent）、语义边色、卡片白/slate 边、amber 高亮——可移植为 MapLibre hex。
- 全屏布局 `(dashboard)/codesets/[id]/layout.tsx`：`/graph` 命中 `isFullContentPage` → `flex-1 overflow-hidden`，子容器 `h-full min-h-0 flex-1`。
- `package.json`：`@deck.gl/{core,extensions,layers,react}@^9.3.4`、`protobufjs@^7.6.4`、`next@^14.2.35`；**无 maplibre-gl**。npm registry 可达（maplibre-gl 5.24.0）。node_modules 已装（缺 maplibre）。

## 鉴权 / 投影现状

- 鉴权：复用 `loadAccessibleProject`，与 manifest/tiles 同栈。
- 投影：现有 deck.gl 直接用世界坐标（OrthographicView，非地理）。MapLibre 是地理引擎（lng/lat + Mercator），**必须把世界坐标投影到经纬度**——M2 后端产 GeoJSON 时投影。
