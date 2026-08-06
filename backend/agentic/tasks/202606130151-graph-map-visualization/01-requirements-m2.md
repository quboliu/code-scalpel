# 01 需求（M2 切片：MapLibre 真地图渲染）

对应 ADR 0023 **修订三（最终架构）**第二刀。M1 布局地基已合 main 并在真实数据验过（文件级、有界、包标签）。本切片**只读 M1 已固化的布局几何**，用 **MapLibre GL JS（开源地图引擎）**把当前干净布局渲成一张能缩放/平移、区有名字、楼有文件名、标签不打架的真地图。

## 背景

- 唯一准则：对齐真实地图。照搬地图软件——直接用 MapLibre GL，缩放/平移/标签碰撞/LOD 免费白拿，不自研。
- 布局是地基、逻辑与 UI 解耦：M2 只读 M1 固化几何渲染，**绝不重算布局**。
- 现有 `/codesets/[id]/graph/map` 走 deck.gl 渲染（R3）+ protobuf 瓦片（R2）。M2 用 MapLibre 取代这条渲染路径。

## 目标

1. **后端 GeoJSON 端点**：从 Neo4j 已固化布局产出 GeoJSON FeatureCollection（区 = Polygon、楼 = Polygon、边 = LineString），世界坐标线性投影到一个小经纬度窗口（参考 anvaka/map-of-github）。鉴权同现有 graph 接口。
2. **前端 MapLibre 渲染**：取代 deck.gl，用 MapLibre GL JS 渲染 GeoJSON——区填充+轮廓+包名标签、楼卡片+文件名（MapLibre 原生标签碰撞）、边细线（语义类着色）；相机 fitBounds 世界范围、缩放/平移自带、LOD 用 zoom-based 显隐（拉远只见区+包名，拉近见楼+文件名）。亮色基调。
3. **退役**：这条路径的 deck.gl 渲染器下线（删）；后端 protobuf 瓦片产线（produceTiles/tile endpoints）留 dormant（与 layout_rebuild 链耦合，不删）。

## 非目标

- 边→路网/高速/bundling（M3）。
- 布局重算（M1 已定）。
- Tippecanoe/MVT 矢量瓦片（M2 dogfood 小，直接 GeoJSON source；大项目 scale 留 follow-up）。
- 符号层 z3（预留不渲染）。

## 用户故事

作为代码集 owner，我打开 `/codesets/[id]/graph/map`，看到一张亮色真地图：彩色城区（区=包/簇）带包名标签 tab；拖动平移、滚轮缩放流畅；拉近看到城区内白色文件卡片，卡片上是文件名，文件名互不重叠（地图引擎自动碰撞剔除）；区与区之间有细线（代码关系）。拉远时只见城区轮廓与包名，不见文件细节。

## 输入 / 输出

- 输入：Neo4j 中 M1 固化布局——File/Entity 节点带 `layout_x/y`、`layout_level`、`community_id`、`layout_block_x/y/w/h`、`package`；`LayoutCommunity` 带 `bounds_x/y/w/h` + node_count；`LayoutEdgeRoute` 带 `points`、`semantic_class`、`cross_community`。
- 输出：`GET /api/v1/projects/:id/graph/map/geojson` → GeoJSON FeatureCollection（lng/lat）；前端 MapLibre 渲染。

## 影响范围

- 后端：`pkg/api/graph`（新增 service 方法 + handler + 路由）、`pkg/graph/neo4j`（新增固化几何读取方法）。无 DB schema 变更、无鉴权变更（复用 `loadAccessibleProject`）。
- 前端：`web/app` graph/map 路由（deck.gl → MapLibre）、`package.json`（加 maplibre-gl、去 @deck.gl/*）。

## 约束

- 绝不碰 live docker 栈；验证 = `npm run build` 绿 + 后端 `go build`/`go test`。live 视觉验收 Fable 做。
- 只取 level2 文件 + level0 区 + 非 :Deleted（排除旧坏布局残留的 level3 stale 符号）。
- 亮色基调（硬性 UI 原则）；标签碰撞用 MapLibre 原生（不自研）。
- commit 中文，footer `task:` + `Co-Authored-By: Claude Fable 5`。

## 风险

- GeoJSON 直发大项目（redis 量级）边数过万→单文件过大。M2 仅 dogfood 小图验证；矢量瓦片化是已知 follow-up。
- MapLibre 文字标签需 glyphs（字体 PBF）源；自托管字体是 follow-up，M2 用可配置的公共 glyphs URL（默认 MapLibre demotiles）。
- 投影线性映射在小窗口内 Mercator 失真可忽略（|lat|≤10°，sec≤1.015）。

## 验收

- `go build ./...` + `go test ./pkg/api/graph/... ./pkg/graph/...` 全绿；新增端点单测覆盖契约（features 字段、投影、level 过滤、鉴权 404/403）。
- `cd web/app && npm run build` 绿。
- 留给 Fable 的 live 对照点：打开 /graph/map 应见 MapLibre 地图、区块+包名 tab、拉近见文件卡+文件名、标签不重叠、缩放平移流畅、亮色基调。
