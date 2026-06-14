# 方案设计——多类关系边渲染（关系层增强，让点任一节点都有邻域）

## 目标

把已存在但未渲染的多类关系边搬上地图：点击任一节点（含无内部调用的叶子函数），都能看到它的关系邻域——
不止 CALLS，还有 RETURNS（返回内部类型）/IMPLEMENTS（实现接口）/EMBEDS（内嵌类型）。对标设计图 `图样式/` 的带标签连线。
**地图框架不动**（MapLibre / 语义缩放 / 区-楼-房间-路网），只在房间关系层增强。

## 切片边界（本增量 = 增量 1）

- **增量 1（本次）**：CALLS + RETURNS + IMPLEMENTS + EMBEDS。这四类都 room↔room 直接可渲染（两端都是房间级符号）。
- **增量 2（下一步）**：READS/WRITES（数据流，目标是 Field 节点）+ ACCEPTS（参数类型，目标是 Parameter 节点）。
  这两类端点不是房间，需**重定向到所属 struct / 参数的类型**（func → struct = "读写了 struct X 的数据"），才不悬空。
- **增量 3（待定）**：节点卡片化（类型图标 + 名 + 签名，需先验证字体 glyph 渲染，避免 tofu）。

## 变更点（全 read-time 派生，改形态只 rebuild server）

### 后端
- `pkg/graph/neo4j/symbols.go`：新增 `RelEdge{SrcID,DstID,RelType}` + `ReadProjectRelEdges`——读 CALLS/RETURNS/IMPLEMENTS/EMBEDS，
  两端都是有 file 的房间级符号（排除 File/Field/Parameter/Result/Deleted）。保留旧 `CallEdge`/`ReadProjectCallEdges` 不删。
- `pkg/api/graph/map_geojson.go`：`computeMapGeoJSON` 改读 `ReadProjectRelEdges`；`buildRooms` 改收 `[]RelEdge`：
  - 楼内分层布局（`layeredLayout`）**只用 CALLS 驱动**（布局稳定，不被其它关系类型扰动）。
  - 所有关系边都 emit 为 feature：`kind:"relEdge"` + `relType` + `scope`(intra/cross) + source/target；id=`reledge:<rel>:<src>|<dst>`。
  - intra 走 `routeOrthogonal`、cross 走既有社区/文件骨架走廊路由（不变）。

### 前端
- `lib/style.ts`：
  - 新增 `callRoadFilter(scope)`——常显调用层 = `relEdge` 且 `relType==CALLS`（其余关系类型默认仅 focus 时显，避免常显刷屏）。
  - `road-call`/`road-call-arrow`/`road-call-cross` 三层改用该 filter（常显观感不变）。
  - 导出 `REL_EDGE_COLORS`：CALLS 按方向（入=蓝/出=橙），RETURNS=紫、IMPLEMENTS=靛、EMBEDS=天蓝、兜底灰。
- `MapLibreView.tsx::focusSymbol`：
  - 聚焦 filter 改 `kind==relEdge`（全关系类型），line-color 用 relType+方向的 case 表达式。
  - 按 relType 分别计数（callers/callees/returns/implements/embeds）。
  - popup 分类展示（任一非 0 即列；全 0 才说"无内部关系边（仅调用 stdlib / 返回基础类型）"——诚实告知而非假装坏了）。

## 兼容性 / 回滚

- feature 的 `kind` 从 `callEdge` 改名 `relEdge`：前端三处 filter + focus 已同步改；无外部消费方（geojson 仅本前端消费）。
- 回滚：revert 本批 commit 即可；read-time 派生，无 schema / 持久化变更，无数据迁移。

## 验证方案

1. `go build ./...` + `go test ./pkg/api/graph/...`（buildRooms 测试改 RelEdge，断言 CALLS 边数）。
2. 部署主栈 server+frontend；curl geojson 断言出现 `relType` 多值（CALLS/RETURNS/IMPLEMENTS）。
3. 前端 puppeteer（`window.__csmap`）：点击有 RETURNS/IMPLEMENTS 的节点 → focus 边非 0、popup 分类计数正确、console 0。
4. 截图深缩放邻域 → Codex 对照 `图样式/` 评审（见 [[feedback-graph-codex-design-review-loop]]）→ 迭代。
