# 交付总结：顶层目录色系 + 省界加粗 + 加宽海洋（本轮 ①②③）

- 任务：202606130151-graph-map-visualization
- commit：7205f671（已 push 到 main）
- 级别：A（多文件、读时派生逻辑 + 前端样式）

## 背景

地图 territory（平滑有机色块）已 land。用户本轮三点诉求：① 色块内文件块边界再清晰粗一点；
② 加宽海洋留白；③ 颜色从"每包无意义哈希"改成"有意义的顶层目录色系"（路标），包身份仍靠点击高亮。

## 关键现状发现（用真实数据，非推演）

拉部署 dogfood 项目真实 geojson 统计包分布：

- 93 个包，9 个顶层目录；**`pkg` 独占 68 个（73%）**，`pkg/api` 又独占 26 个。
- 结论：纯按顶层目录上色会让全图 73% 同一色系。但这反而是**诚实的架构信号**（代码极度集中在
  `pkg/*`），且配合"族内色相抖 + 明度散开 + 点击高亮"，邻包仍可分。故采纳顶层目录色系，让最大目录
  拿最显眼基色相。

## 实施

### ① 省界加粗（`style.ts` building-outline）

`slate-400(#94a3b8)→slate-500(#64748b)` 深一档；线宽 `1.6→3.0`；不透明度 `0.8→0.95`。

### ② 加宽海洋（`map_territory.go` + `map_geojson.go`）

- `territoryCutoffMul 2.6→1.8`：海岸线收紧、海洋更宽（cutoff 调小=判海洋更早）。
- `packageSubPad 60→96`：包国子块间隙更宽 → 包国之间更通透。
- 诚实预期：不会形成"独立大洲"，只是更疏朗的群岛观感（已与用户对齐）。

### ③ 顶层目录色系（`map_geojson.go` + `style.ts`）

- 新增 `topDir`（取包路径首段）、`pkgColors`（目录层级→hex）、`hslHex`（HSL→hex）。
- `pkgColors`：顶层目录排序（包数降序 tie 名字）→ 分配 `familyHues` 基色相；包在族内
  `base ± band/2`（band=42°）色相微抖 + 黄金比明度散开（0.44..0.64）。
- 后端 district/building 要素发 `color`（hex），不再发 `colorIndex`。
- 前端 `district` 各层 `districtColor()`（match colorIndex）→ `['get','color']`；删掉
  `DISTRICT_COLORS`/`districtColor()`/后端 `colorIndex()`/`mapColorPaletteN`（连根清死代码）。
- 包身份精确区分仍走点击高亮（同包同色岛一起亮、选中岛最亮）。

## 验证

- `go build ./...` / `go vet` / `go test ./pkg/api/graph/` 全绿；新增 `TestTopDir`、
  `TestPkgColors`（合法 hex + 确定性 + 同顶层目录同族断言）。
- `npx tsc --noEmit` exit 0；style.ts 无 DISTRICT_COLORS/districtColor/colorIndex 残留。
- 部署 server+frontend，容器 `.Created` 确认 recreate（23:36，原 22:33/22:20）。
- puppeteer 真实 live 验证（frontend-verify）：
  - 真实 geojson：252 色块全带 `color`、**零 colorIndex 残留**；9 个顶层目录各成清晰色相族
    （pkg→蓝 hue 194-236、cmd→绿、internal→橙、tests→紫…）。
  - 默认视图 zoom 5.15：250 色块渲染、92 种颜色、console error 0、海洋留白充足。
  - zoom 9.5 省级视图：`api/graph`（蓝包国）内 analysis_handler/handler/bookmark_handler
    三省块被清晰加粗圆滑省界分开；旁邻 `internal`（amber）；分色正确、省界醒目。

## 截图（live，/tmp）

- `/tmp/map-default.png`：默认全景（疏朗群岛 + pkg 蓝主导）
- `/tmp/map-z9_5.png`：省级（省界加粗 + 包国分色）— 本轮最能体现 ①③
- `/tmp/map-deep.png`：房间层（teal 关系走廊，参考）

## 待用户拍板 / 后续

- ② 海洋宽度是否合适（默认视图偏疏朗，可在 1.8↔2.6 间微调）。
- 后续单独立项：④关系边/点击追链 ⑤耦合诊断面板 ⑥搜索定位。
