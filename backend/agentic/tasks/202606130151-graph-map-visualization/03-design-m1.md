# 03 设计（M1 切片：布局地基——力导向 + 社区聚类）

对应 ADR 0023 **修订三（最终架构）**。本切片**只做布局地基**：算每个文件的世界坐标、每个社区的区域、每条边的道路路径（M1 简版直线），确定性固化。**不碰任何 UI / MapLibre 渲染**（那是 M2/M3）。验收门=纯几何骨架（裸点 + 裸线 + 区 hull）是否一张合理地图。

## 1. 第一性目标

布局是地基，逻辑与 UI 由布局解耦。布局产物（每点坐标 + 每边形态）= 逻辑层与 UI 层的契约。本切片产出确定性几何，并以一张 `skeleton.png`（裸骨架）作为独立且先于 UI 的验收证据。

## 2. 候选方案对比

| 方案 | 宏观摆位 | 微观文件 | 取舍 |
| --- | --- | --- | --- |
| A 全局单次力导向（GMap/map-of-github 原味） | 力导向自然成簇 | 同一次力导向 | 簇视觉分离但 bbox 易交叠、世界无界，非重叠不可保证 |
| B 两段式（微观社区内 + 宏观社区图）+ Go 去重叠打包 | 社区图力导向定中心 + Go push-apart 去重叠 | 各社区内子图力导向 | 社区**保证不重叠 + 世界有界**，耦合近仍保留；更"城市式" |

选 **B**。理由：M1 验收门硬性要求「簇分离不重叠、世界有界」，全局单次力导向给不出保证；两段式是城市地图（离散城区 + 街道留白）的自然建模，且去重叠在 Go 侧可测、确定性可控。

## 3. 最终方案：职责切分

- **聚类（Go）**：复用仓内确定性 Louvain（`pkg/graph/layout/louvain.go`），改跑在**文件图**上（旧版跑在包图上）。
  - **为何不引 `graphology-communities-louvain`（JS）**：仓内 Louvain 已 battle-tested、确定性（固定迭代 + 字典序 tie-break）、有单测；JS louvain 需手工播种 rng，determinism 脆弱。算法同为 Louvain，符合「力导向 + 社区聚类」业界标准。区 = 文件簇（同包文件因包内边稠密自然聚拢；跨包强耦合会并簇）。
- **力导向（JS 子进程）**：`pkg/graph/layout/forcemap`（Go 客户端）→ `deployments/docker/layout-forcemap/index.js`（Node CLI），用 **`ngraph.forcelayout`**（map-of-github 同款 OSS）。
  - **微观**：对每个社区的诱导子图跑力导向 → 文件局部坐标（世界单位，已缩放到卡片密度、归一化使卡片落在 `[0,W]×[0,H]`）+ 社区局部 bbox（W,H）。
  - **宏观**：以社区为超节点、社区间边权求和建社区图，跑力导向 → 社区中心（耦合紧的社区相邻）。
  - **协议**：JSON over stdin/stdout（免 protoc；复用 elk/ 的「Node CLI 子进程 + Go shell 调 + ctx 取消 + timeout + stderr 捕获」模式）。
  - **确定性**：固定 seed → mulberry32 播种初始坐标（非随机初始化）+ 固定迭代数；输入按 id 排序。
- **宏观去重叠打包（Go，`pkg/graph/layout/pack.go`）**：以宏观中心为种子，对社区 bbox 做确定性 push-apart（含 CommunityGap 留白），保证两两不重叠；残留兜底=全局均匀放大中心直至分离（有限步必收敛）。再整体平移使世界 min=0（有界、正坐标）。
- **映射（Go，`compose.go`）**：社区 origin = 打包中心 −(W/2,H/2)；文件世界坐标 = origin + 局部坐标；社区 `Bounds` = 打包后矩形；文件卡片 `FileBlock.Rect` = 以文件点为中心的统一卡片；边路由 = 两端文件世界坐标直线（M1 简版，`CrossCommunity` = 端点社区不同）；符号节点定位在其文件点（z3 锚点预留，不渲染）；包/模块节点定位在社区中心。

## 4. 接口 / 数据结构变更

- **退役** `layout.Layouter` 旧签名（`LayoutGraph→LayoutGeometry`，compound 容器 + 正交端口边）及 `LayoutCommunityInput/LayoutNodeInput/LayoutEdgeInput/LayoutParams/LayoutContainer/LayoutPositionedNode`。
- **新增** 力导向接口：
  - `Layouter.Layout(ctx, ForceGraph) (*ForceLayout, error)`
  - `ForceGraph{Nodes []ForceNode(ID,CommunityID), Edges []ForceEdge(Source,Target,Weight), Params ForceParams(Seed,Iterations,FilePitch,CommunityGap)}`
  - `ForceLayout{Nodes []ForcePositionedNode(ID,CommunityID,X,Y 局部), Communities []ForceCommunity(ID,W,H,CenterX,CenterY)}`
- **`Result` 结构不变**（`Nodes/Communities/Aggregates/Blocks/EdgeRoutes/Stats`）——保住 maptile / WriteLayout / GetLayoutCommunities / 增量复用全部下游契约。仅几何来源从 ELK 换成力导向。
- **`Options`**：去 ELK 专属（NodeSpacing/LayerSpacing/SymbolWidth/SymbolHeight）；保留 FileWidth/FileHeight/CommunityPadding/CommunityGap/CornerRadius/StructuralPackageThreshold/RedrawOverlapThreshold；加 ForceSeed/ForceIterations。
- **`Validate`（契约，仅测试路径调用）**：从 ELK 契约（卡片零重叠 + 卡片含于容器 + 边正交）改为 M1 力导向契约：① 坐标/bounds 有限（无 NaN/Inf）；② 社区 bbox 两两不重叠；③ 文件卡片落在社区 bounds 内；④ 边路由 ≥2 个有限端点（连通）。**去掉**卡片两两不重叠（M1 文件=点，卡片打包/treemap 留 M3）与边正交（M1 直线）。
- **配置/接线**：`internal/config` `LayoutElk*`→`LayoutForcemap*`（去 Proto）；`cmd/worker` `elklayout.New`→`forcemap.New`；5 个 worker Dockerfile `layout-elk`→`layout-forcemap`、去 proto 拷贝、`GRAPH_LAYOUT_ELK_SCRIPT`→`GRAPH_LAYOUT_FORCEMAP_SCRIPT`。
- **删除**：`pkg/graph/layout/elk/`、`proto/maplayout/`、`deployments/docker/layout-elk/`。

## 5. 实施切片（垂直）

1. layout 核心：types（新接口 + Compute）+ compose（buildFileGraph + mapForceLayout）+ pack（去重叠）+ validate（新契约）；同步改两处 fake（`grid_layouter_test.go` 内 + `layouttest/grid.go`）。
2. forcemap：Go JSON 子进程客户端 + Node `index.js`（ngraph.forcelayout 微观 + 宏观）+ Node smoke 测试。
3. 撤 ELK：删 elk/ + proto/maplayout/ + layout-elk/；改 config / worker / 5 Dockerfile。
4. 骨架：gated Go 测试从本仓 Go 源（go/parser 导入关系）建 dogfood 文件图 → 真实 Compute（real forcemap）→ stdlib image/png 画裸骨架（点按簇着色 + 边细线 + 区 hull）→ 落 `skeleton.png`。
5. 验证：`go build ./...` + `go test ./pkg/graph/...` + Node smoke + 跑骨架 + 自检采样（世界 bounds / 区数 / 区标签样例 / 节点数 / 确定性 -count=3 / 社区不重叠）。

## 6. 兼容性 / 回滚 / 不丢功能

- 不丢功能：`GetLayoutCommunities`、方案二 `layout_rebuild` 异步链（`ComputeProjectLayout(Incremental)`）、`produceTiles`、增量按社区复用（`composeIncrementalResult`/`merge*`）全部保留——它们只依赖 `Result` 结构与 `Layouter` 注入，结构未变。
- 回滚：本切片在隔离分支；如骨架不达标，revert 分支即可，主栈不受影响（绝不碰 live docker 栈）。
- 高风险点：worker Dockerfile + config env 改名属部署配置（P 级邻域）；但仅内部 env，无对外 API；新镜像需重建 worker。M1 验证不重建 live worker（本地 Node 跑 CLI + go test）。

## 7. 三高（工业级）

- **高性能**：力导向只跑文件图（dogfood ~490 文件，非数千符号）；社区分治微观子图规模有界；宏观社区图仅数十节点。固定迭代数上界，子进程 5min timeout。
- **高可用**：CLI 失败 fail-closed（Go 报错不静默退化）；stderr 捕获；ctx 取消杀子进程；空图不起子进程。
- **确定性**：seed + 固定迭代 + 排序输入 + Go 确定性聚类/打包 → 同输入同输出（-count=3 与 CLI 多次对账）。

## 8. 留给后续切片

- M2 MapLibre：消费 `Result`（世界坐标 + 社区 bbox + 直线边）→ GeoJSON + 瓦片 + 样式；本切片世界坐标即其底图。
- M3 道路层：把 M1 直线边升级为正交/曲线道路 + 社区间高速 + 边聚合 + LOD 密度收敛；卡片 treemap 打包（恢复卡片零重叠契约）。
