# 05 交付（切片 R2：瓦片适配 ELK 边路由）

> 状态：代码完成 + Go 单测/性能门禁/竞态 + 前端 vitest + `npm run build` 全绿。
> 不碰 live docker 栈；live 端到端验收（隔离栈 + 浏览器观感）留给 Fable / R3。

## 1. 需求与范围

ADR 0023 修订 R / 03-design.md 第五节 R 实施切片 R2：把 R1 临时映射进既有瓦片 proto 的 ELK 边路由
正式化为一等「建筑蓝图」要素，按 LOD 切瓦片。范围 = 瓦片 proto 一等化 + produceTiles 按 LOD 切分 +
前端 decode 契约对齐 + 测试。**不在 R2**：deck.gl 渲染样式（R3）、交互/验收（R4）、方案二（worker.go/job/
rebuild 端点/前端轮询）。

## 2. 现状（改前）

- proto `tile.proto`：R1 临时态——社区内边映射进 `RoadColumns`、社区间边映射进 `TrunkLine`、
  地块用 `NodeColumns`、社区几何散列在 `LowClarityLayer`。无端口/箭头/语义类一等列、无卡片标题副标题、
  无容器 tab 元信息、标签无 kind。
- `maptile/builder.go`：产 LOD1 社区瓦片（**死代码**：前端只取 z2，社区走 manifest 低清层）+ LOD2 文件地块 +
  RoadColumns 街道 + TrunkLine 干道。
- 前端 `decode.ts/types.ts` 解 NodeColumns/RoadColumns/TrunkLine；`aggregate.ts`→`layers.ts` 渲染链。

## 3. 设计落地

**proto 一等化**（退役 NodeColumns/RoadColumns/TrunkLine）：
- `EdgeColumns`：ELK 正交端口边路由列式（z2 区内边 + z0/z1 社区间边共用）——points+offset bendpoints
  折线、source/target 端口、arrow、semantic_class、weight、corner_radius、cross_community、社区对、端点 id。
- `CardColumns`：文件卡片——title/subtitle/symbol_count/area_tier/level/rect。
- `ContainerColumns`：容器盒几何 + 标签 tab（label/level/node_count/file_count）。
- `LabelSet.kind`：0 容器 / 1 卡片 / 2 边文案。
- `LowClarityLayer = {ContainerColumns containers, EdgeColumns edges}`；manifest grids 仅 z2。

**produceTiles 按 LOD 切分**（直接消费 `Result.EdgeRoutes`，不重算路由）：
- z0/z1：容器（社区/包，带 tab）+ 社区间聚合边（cross_community=true）→ manifest 低清层永驻；退役 z1 瓦片。
- z2：文件卡片 + 区内边（逐边折线/端口/箭头/语义类）+ 卡片标签（kind=1）+ 边标签（kind=2，布点于折线弧长
  中点，`MaxEdgeLabels` 护栏防大图 O(n²) 碰撞爆炸）。

**前端 decode 契约**：decode.ts/types.ts 解一等字段成 typed array 视图供 R3；低清层额外适配出 layers.ts
兼容视图（`communityX...` = containers.* 零拷贝别名、`trunks` = 社区间边逐边拆解），故 **layers.ts 零改动**
（渲染升级是 R3）。aggregate.ts/MapGraphView 仅机械对齐字段名（cards/edges），对外产物形状不变。

## 4. 验证

| 项 | 命令 | 结果 |
| --- | --- | --- |
| Go 编译/静态 | `go build ./...` + `go vet ...` | 通过 |
| 瓦片产线单测 | `go test ./pkg/graph/maptile ./pkg/api/graph -short` | 通过（LOD 切分对账/社区间边/标签分档/卡片边一等字段/确定性/ctx-cancel/ETag） |
| 性能门禁 | `go test -run TestBuildPerfLiveScale -v` | **316ms<30s**；79830 区内边 / 29 社区间边 |
| 竞态 | `go test -race ./pkg/graph/maptile` | 无 DATA RACE |
| 前端 decode 契约 | `npx vitest run .../decode.test.ts` | 2 passed |
| 前端构建 | `cd web/app && npm run build` | 通过（tsc 跨 decode/aggregate/layers/types 类型检查） |

无 ground truth → 正确性 = 自洽（列等长 + LOD 切分对账 res.EdgeRoutes）+ 确定性（字节级 Marshal）+
重构行为保持（aggregate 产物形状不变 + layers.ts 零改动）。

## 5. 留给 R3 的渲染对接

- **卡片**：`CardColumns.{x,y,w,h}` 圆角矩形 + 阴影；`title`（文件名，顶部）+ `subtitle`（包名，小字）SDF
  TextLayer；`symbol_count`/`area_tier` 右上角徽标；`id` 选中键。
- **容器**：`ContainerColumns.{x,y,w,h}` 淡色块底（communityId tint）；左上 `label` 标签 tab，`level` 控样式；
  `node_count`/`file_count` 角标。低清层永驻（manifest），任何档常画。
- **边**：`EdgeColumns` 第 i 条边 = points[offset[i]*2..offset[i+1]*2] 折线，细正交线 + jointRounded
  （corner_radius 圆角）；按 `arrow` 在 `targetPort` 画箭头 IconLayer 三角；`semantic_class==='type'` 走虚线
  （implements）；`cross_community` 分干道/街道配色粗细（weight→线宽）；`source_id/target_id` 供选中高亮（R4）。
- **标签**：`LabelSet.kind` 分样式——0 容器名大字、1 卡片名中字、2 边文案小字贴线；只画 `min_lod ≤ 当前 lod`。
- 前端低清层当前以 `trunks`（兼容视图）渲染；R3 可改用 `lowClarity.containers` + `lowClarity.edgeColumns`
  一等视图，并把 z2 边渲染从 `aggregateRoads`（仅 path/width）升级为消费 `edges` 端口/箭头/语义类。

## 6. 风险自评

- **proto 字段号复用**：退役旧消息后字段号在新消息复用——主栈瓦片为派生物每次布局重产、DB 全 seed 可重建，
  无 wire 兼容包袱（与既有「DB 全 seed 无需备份」一致）。风险低。
- **边标签成本**：逐边布点用全局贪心碰撞（O(候选×已放置)），`MaxEdgeLabels=4000` 护栏 + 重要度排序兜底；
  live 量级 316ms 实测无忧；超大项目若标签密可再调档（backlog）。
- **layers.ts 兼容视图**：decode 为低清层合成 `trunks` 逐边对象（边数有界 O(社区²)，可接受）。R3 接管后可删，
  非长期债。
- **未做 live 浏览器验收**：本切片只到 build/test 证据档；地图实际渲染对错由 R3 + Fable live 验。
