# 03 方案设计 · 布局深化（z3 函数房间 + 包内递归路网）

task: 202606130151-graph-map-visualization
级别: P（A1 动 layout 流水线 + Neo4j schema + worker 重跑）；B1 为 A（读时派生）

## 背景与用户拍板

M3 后用户 live 反馈两处布局缺口（认可）：① 粒度只到文件，**拉进文件楼里是空白**（z3 符号/函数
M1 故意推迟）；② **包内 file→file 小路仍直线**，无弯折/走廊。用户要"能缩放到函数"+"包内漂亮布局"。

**形态已拍板（带图问答）**：
- 楼内函数 = **楼层平面图（房间）**：函数=矩形房间，面积∝LOC，房间间留走廊，内部调用=走廊小路。
- 包内路网 = **递归骨架走廊**：跨包用的 Gabriel 骨架法则**递归用到包内**，全图自相似（fractal）。

**贯穿原则**：一套布局法则、全图自相似——城市间(M3 已做)/包内楼间(B1)/楼内房间走廊，
缩放层层揭开，UI 照搬地图软件室内地图（indoor map）。

## 现状关键事实（feasibility）

- `layout.Node` 无行号字段；但 Neo4j `Entity` 有 `start_line`/`end_line`（`analysis.go`）→ LOC 可取，
  需给 `layout.Node` 加 `StartLine/EndLine` 并在 layout provider（`neo4j/layout.go` ForEachNode）读出。
- `compose.go:140` **丢弃同文件边**（`sf==df` skip）→ 楼内调用边当前不存在，A1 须保留。
- 符号已在 `fg.groups[fileID].symbols`（attributeSymbolFile 归属）→ 房间布局有输入。
- 楼=统一 220×96（`Options.FileWidth/Height`）→ A1 须**楼面积∝函数数/LOC**，房间才装得下。
- 符号**完全不在固化 Result**（mapForceLayout 只产 File+包）→ A1 **必须**走 layout 包+持久化（读时拿不到符号）。
- 文件楼几何在固化 Result（`Blocks` 的 `FileBlock.Rect`）→ **B1 可读时派生**（无需新数据）。

## B1：包内递归骨架走廊（读时，先做）

复用 M3-B 的 backbone（抽成可对任意 rect 集合建 Gabriel 图的核心 `newBackbone(ids,centers,bounds)`）：
- 按社区分组文件楼（center=楼点、bounds=`FileBlock.Rect`）；每社区建**文件级 Gabriel 骨架**。
- 社区内 file→file 边（`roadClass=local`）改为沿该社区文件骨架走廊路由（源楼→闸→骨架→闸→目标楼），
  复用骨架边 = 包内 bundling。社区<3 文件退化为直连。
- 渲染圆角。O(Σ Nᵢ³)，最大社区文件数有限，读时可接受。
- 不改 schema/worker。**改路形只 rebuild server**。

## A1：z3 函数房间（layout 包 + 持久化，后做，P 级）

切片化（每片可 land+验）：

1. **A1-data 流水线带符号**：`layout.Node` +`StartLine/EndLine`；provider 读 `start_line/end_line`；
   `compose.go` 保留同文件符号边（不再 `sf==df` 全 skip，单独收集为 intra-file edges）。
2. **A1-layout 房间布局**：每文件楼内 squarified treemap 摆房间（面积∝`EndLine-StartLine`，下限保底），
   房间间留 padding（走廊）；**楼尺寸∝Σ房间**（楼不再统一）；楼内调用边走文件内递归骨架走廊
   （房间=节点，复用 B1 的 backbone 核心）。产出 `Result.Rooms []Room{FileID,SymbolID,Name,Rect,...}`
   + `Result.InteriorEdges`（楼内 file 局部坐标）。复用 `FileBlock.InteriorAnchor`（已预留）。
3. **A1-persist**：Neo4j 新 `LayoutRoom`/`LayoutInteriorEdge`（仿 `LayoutEdgeRoute` replace 模式，
   按 layout_version 原子重建）；read 路径回读。
4. **A1-geojson+前端**：GeoJSON 出 `kind:room`(Polygon)+`kind:roomLabel`+`roadClass:interior`；
   前端房间填充/描边/标签 + 楼内小路，**全部 zoom-gated LOD**（拉到该楼才显，扛 3 万符号）；
   楼"拉近变容器"观感。
5. **A1-worker**：worker 重跑 layout_rebuild 填充；live 真实数据验"缩放到函数"。

## 兼容/回滚/三高

- B1 纯派生，回滚=revert。A1 schema 加表（非改表），旧版本无房间则楼内空白（与今同），向后兼容。
- 高性能：B1 读时 O(ΣNᵢ³) 有界；A1 房间布局/持久化在 worker 离线，读时只读；房间 LOD zoom-gated
  防 3 万符号一次渲染。高可用：纯确定性派生，失败不影响上层楼/区。
- redis（AST 215 万符号级）：A1 必配 LOD + 可能 decimation（scale 后续）。

## 验证

- B1：单测（社区内 backbone 走廊、bundling、退化）+ live 截图（包内小路弯折汇入、不交叉）。
- A1：单测（房间 treemap 面积序、楼尺寸∝内容、楼内边走廊）+ live（拉进文件见函数房间+楼内小路、
  缩放连续 city→district→building→function、console 0）。截图落 `~/WorkSpace/DataVolume/pics/`。
