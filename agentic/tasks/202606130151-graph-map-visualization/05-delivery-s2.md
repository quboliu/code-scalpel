# 05 交付（S2 切片）：瓦片产线 + PG 瓦片表 + manifest/tiles API（D6）

> 状态：S2 代码闭环，单测全绿（无 live 栈，按纪律走 SQLite/内存 fixture + proto 生成 + go build/test）。
> 基线：S1 已合 main（63b7a1b5）。本切片在隔离 worktree 实施。

## 一、范围回顾（设计 D6/D8 + S1 两条债）

- A. protobuf 瓦片 schema（列式载荷）。
- B. PG 瓦片表 + 产线（布局完成后产整套瓦片、原子切版本、旧版回收、标签预计算）。
- C. 分发 API（manifest + 批量 tiles，强 ETag，owner/可见性鉴权同栈）。
- D. 测试（产线单测 + 街道零穿楼契约扩展 + API 测试，fail-closed 无 t.Skip 假绿）。
- 正式处理 S1 两条债：增量冻结社区几何复用；区内街道级避楼。

## 二、变更清单

### proto schema（A）
- 新增 `proto/map/v1/tile.proto`（package codescalpel.map.v1）+ 生成 `tile.pb.go`，沿用仓库
  protoc 管线（无 buf）。消息：`GridParams / WorldBounds / LodThresholds / TrunkLine /
  LowClarityLayer / CellIndex / LabelSet / MapManifest / NodeColumns / RoadColumns /
  MapTile / MapTileBatch`。全列式（节点 xy/尺寸/档/社区、道路折线 points+offset/宽/类型/
  圆角档、标签 xy/文本/重要度/min_lod），manifest 带 layout_version、各 LOD 网格、世界框、
  换档阈值、z1 全量低清层（社区色块 + 干道）、社区标签、非空瓦片索引。

### PG 表 + 产线（B）
- 新增 `internal/models/graph_map_tile.go`：`GraphMapTile`（PK 五元组 project_id+layout_version+
  lod+cell_x+cell_y，payload bytea）、`GraphMapManifest`（PK project_id+layout_version）、
  `GraphMapVersion`（project_id PK → active_version 指针）。
- 新增 `pkg/graph/maptile/`：
  - `builder.go`：把 layout.Result 物化成 manifest + 瓦片。LOD 0=城市轮廓（社区+干道，走
    manifest 低清层永驻，无瓦片）；LOD 1=城区（社区地块瓦片）；LOD 2=街区（文件街区 + 物化
    街道 + 文件标签瓦片）。边**流式**消费 + 聚合到**文件级**再逐边正交 A* 避楼（坍缩符号级
    百万边，控大图成本）。社区街道网格懒建缓存。标签每档预计算（重要度排序 + 贪心碰撞消解）。
  - `tileset.go`：空间网格（cell 数超 MaxCellsPerAxis 自动放大 cell）+ 列式瓦片累加器 +
    确定性输出 + cell_index。
  - `store.go`：`SaveBuild` 单事务原子落盘（写新版 manifest+瓦片 → 切 active 指针 → 回收旧版），
    `GetManifest / GetTiles（批量，行值 IN）/ ActiveVersion`。
- AutoMigrate：`cmd/server/main.go` 模型列表加入三张新表（吸取 analysis_runs 漏注册导致 live 500
  的教训）；worker 不 own 迁移，仅在 `cmd/worker/main.go` 用 `WithTileStore(maptile.NewStore(db))`
  接入产线。
- 接线：`pkg/graph/neo4j/layout.go` 的 `LayoutPrecomputer` 加 `produceTiles`，在
  `ComputeProjectLayout` 与 `ComputeProjectLayoutIncremental` 写盘成功后产瓦片。瓦片是几何
  派生物，失败记 warn 不回滚布局（下次布局重产）。

### 分发 API（C）
- 新增 `pkg/api/graph/map_tiles.go`：Service `GetMapManifest / GetMapTiles` + Handler
  `GetMapManifestHandler / GetMapTilesHandler`，鉴权走现有 `loadAccessibleProject`（owner /
  public 可读）。注册路由 `GET /:id/graph/map/manifest`、`GET /:id/graph/map/tiles?lod=&cells=`。
  响应 `application/x-protobuf`，强 ETag = fnv(version‖scope)，命中 If-None-Match 返回 304。
  cells 格式 `cx_cy,cx_cy,...`，单请求上限 256 cell。Service 在 `NewService` 自动构造
  mapTileStore。

### S1 两条债的正式处理
- **债 1（增量冻结社区几何一致）**：`pkg/graph/layout/types.go` 的 `composeIncrementalResult`
  改为按社区分治复用——受影响社区取 current 新几何，冻结社区复用 previous 的 Blocks/Trunks
  与 Community.Bounds（新增 `mergeBlocksByCommunity / mergeTrunksByCommunity`）。前提：
  `pkg/graph/neo4j/layout.go` 的 `WriteLayout` 显式持久化街区 `block_x/block_y`，
  `readExistingLayout` 回灌 Blocks（文件级节点重建矩形）+ Trunks（`readLayoutTrunks`）+
  社区 Bounds。→ 瓦片按 layout_version 重产时冻结区几何稳定。
- **债 2（街道级避楼）**：`pkg/graph/layout/street.go` 新增 `CommunityStreetGrid`（复用 router.go
  的 `orthogonalAStar`/网格原语，文件街区为障碍、gutter 可走，端点街区临时解禁），瓦片产线物化
  区内街道时逐边 A* 避让。`validate.go` 扩展 `ValidateStreetsClearBuildings`（街道零穿楼），
  `tests/graphtest/layout.go` 加 `AssertStreetsClearBuildings`。

## 三、验证结果（命令见 commands.md S2 段）

- `go build ./...`、`go vet`（graph/api/models/proto）通过。
- `go test ./pkg/graph/maptile/`：manifest/tiles 内容、cell_index 一致、确定性（两次 build proto
  字节级相等）、街道零穿楼契约、store 原子切版本 + 旧版回收 + 缺失 cell 返回为空，全过。
- `go test ./pkg/graph/layout/`：债 1 merge 复用、债 2 街道避让正向 + 负向（直穿被抓）全过。
- `go test ./pkg/api/graph/`：manifest 未建 404、建后 200+ETag+304、tiles 批量取（缺失 cell 跳过）、
  坏 lod 400、非 owner 403 全过。
- 回归 `./pkg/graph/... ./pkg/api/graph/... ./tests/graphtest/` 全绿。

## 四、不在 S2 / 留给 S3

- 一切前端（deck.gl 渲染器、相机、LOD、兜底加载）= S3。
- live 栈端到端、redis 级 5min 产线压测、帧率/首屏闸门（D10）= 需真实栈，S3/S5 验收期跑。
- LOD 语义简化：S1 仅产社区 Bounds + 文件 Blocks，无独立「包」几何，故 z1 映射为社区级地块
  （非严格「包」级）；道路 bucket 按首点 cell 归属（跨 cell 道路在边界轻微 overdraw，前端整条
  折线渲染不受影响）。

## 五、S3 前端对接说明（字段语义）

- **消费方式**：先 `GET .../graph/map/manifest` 拿 `MapManifest`（含 layout_version、各 LOD 的
  `GridParams`、`WorldBounds`、`LodThresholds`、`LowClarityLayer`、`CellIndex`、社区标签）。z0/z1
  低清层（社区色块 + 干道）随 manifest 永驻内存（D8），平移未加载区先画它，绝不空白。
- **取瓦片**：按相机视口算可见 cell（`floor((world-origin)/cell_size)`，参数取 manifest.grids[lod]），
  `GET .../graph/map/tiles?lod=2&cells=cx_cy,...`，解码 `MapTileBatch.tiles`。强 ETag 直接灌 fetch
  缓存。预取环按平移速度向前多取一圈。
- **换档**：`LodThresholds`（z1_max_px=8 / z2_min..max=8..40），按文件街区屏幕像素宽全局统一判定，
  上下行 15% 滞回（前端实现）。
- **字段**：`NodeColumns` 列式（x/y=地块左上角、w/h、area_tier 1..5、community_id、level、
  symbol_count），LOD1 为社区地块（level=Community）、LOD2 为文件街区（level=File）。
  `RoadColumns`：points 全道路拼接 [x0,y0,...]，offset[i]..offset[i+1] 为第 i 条路点区间，
  road_type 0=street/1=ramp/2=trunk，semantic_class 上色。干道（trunk）几何在 manifest 的
  `LowClarityLayer.trunks`，各档常画；瓦片 RoadColumns 只含区内街道/匝道。`LabelSet` 列式
  （x/y/text/importance/min_lod），前端只画当前档 min_lod ≤ 当前 lod 的标签。
- **坐标系**：世界坐标，deck.gl OrthographicView 直接用；y 向下（地块左上角约定）。
EOF
echo OK