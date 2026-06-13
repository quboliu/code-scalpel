# 05 交付（M1 布局地基：力导向 + 社区聚类）

对应 ADR 0023 **修订三（最终架构）**第一刀。本切片**只做布局地基**（算坐标 + 区域 + 边路径，确定性固化），不碰 UI/MapLibre。

## 闭环结论：已闭环

布局地基跑通并经裸骨架验收门：dogfood 真实图（519 文件）经「力导向 + 社区聚类」产出确定性世界坐标 + 区域 + 直线边路由，骨架呈现一张合理的城市式地图（彩色城区分离不重叠、耦合近、世界有界、道路连通、区标签为包名）。Go 全模块 build + 单测（含 maptile/graphtest 契约、-count=2）全绿；Node CLI smoke 确定性通过。

## 变更说明

### 工具选型

- **力导向**：`ngraph.forcelayout`（map-of-github 同款 OSS）。Node CLI 子进程，JSON over stdin/stdout（免 protoc）。微观=每社区子图局部坐标；宏观=社区图社区中心。确定性=mulberry32(seed) 播种 + 全程 `Math.random` 钉死 + 显式初始坐标 + 固定迭代。
- **社区聚类**：复用仓内确定性 **Go Louvain**（`louvain.go`）改跑文件图。**为何不引 graphology-communities-louvain（JS）**：仓内 Louvain 已 battle-tested、确定性（固定迭代 + 字典序 tie-break）、有单测；JS louvain 需手工播种 rng，determinism 脆弱。算法同为 Louvain，符合「力导向 + 社区聚类」业界标准。
- **宏观去重叠打包 + 压实**：Go 侧（`pack.go`），确定性 push-apart（含 CommunityGap）+ 均匀放大兜底（保证不重叠 + 世界有界）+ 朝质心压实（填空隙、收离群城区，世界从 78k×81k 压到 16k×21k）。

### 撤 ELK 范围

- 删：`pkg/graph/layout/elk/`（client + 集成/perf 测试）、`proto/maplayout/v1/`（proto + 生成 pb.go）、`deployments/docker/layout-elk/`（TS CLI）。
- 改接线：`internal/config`（`LayoutElk*`→`LayoutForcemap*`，去 Proto）、`cmd/worker/main.go`（`elklayout.New`→`forcemaplayout.New`）、5 个 worker Dockerfile（`layout-elk`→`layout-forcemap`、去 proto 拷贝/去 tsc build/去 dist、`GRAPH_LAYOUT_ELK_SCRIPT`→`GRAPH_LAYOUT_FORCEMAP_SCRIPT`、`npm ci --omit=dev`）。

### 新增

- `pkg/graph/layout/forcemap/client.go`：Go JSON 子进程客户端（实现 `layout.Layouter`，复用 elk 的 ctx/timeout/stderr 模式）。
- `deployments/docker/layout-forcemap/`：`index.js`（ngraph 力导向 CLI）+ `package.json` + `package-lock.json` + `test/smoke.js` + `.dockerignore`。
- `pkg/graph/layout/pack.go`：宏观去重叠打包 + 压实。
- `pkg/graph/layout/skeleton/skeleton_test.go`：gated 骨架验收门（dogfood 文件图 + 真实 CLI + stdlib PNG + 自检采样）。

### 改写（layout 核心）

- `types.go`：`Layouter` 接口 `ForceGraph→ForceLayout`（取代 ELK compound）；`Compute` 主流程改为「文件图聚合 → Louvain → 力导向 → 打包 → 映射」；`Options` 去 ELK 专属加 ForceSeed/ForceIterations；`canonicalFile` 修正（文件节点与其符号同键，消除旧版双卡片 bug）；`Result` 结构保持不变（保住全部下游契约）。
- `compose.go`：`buildFileGraph`（聚合到文件级 + 有向/无向边）+ `buildForceGraph` + `mapForceLayout`（区域 origin + 局部坐标 → 世界坐标、主导包标签、直线边路由）。
- `validate.go`：契约改为 M1 力导向版（有限 + 社区不重叠 + 卡片含于区域 + 边连通；去掉卡片零重叠与边正交——M1 文件=点，卡片 treemap/道路精修留 M3）。
- 两处 fake（`grid_layouter_test.go` / `layouttest/grid.go`）改为新接口。

## 关键产物

- **skeleton.png**：`agentic/tasks/202606130151-graph-map-visualization/skeleton.png`

## 自检采样实际值

世界 16682×21838（有界）；区 65（几十级，<102 包，不过碎）；区标签 = `pkg/agent` / `internal/bootstrap` / `pkg/api/graph` 等包名（非类名）；节点 519=文件数级；社区重叠 0；确定性 3 次/count=2/smoke 两次一致。详见 04。

## 自评风险

1. **dogfood 边为合成**（包内星形 + 真实 import），非来自 live neo4j（隔离纪律不连主栈）。真实图边更稠密（符号级聚合），社区数会更接近包数、骨架更紧实——本骨架是「等价规模 fixture」的下界证据，结构与标签语义已对。
2. **力导向物理参数**（gravity/springLength）为本数据规模调校；超大图（redis 量级）密度/收敛待 M2 接 live 后复核（迭代数有上界 + 子进程 5min timeout 兜底）。
3. **M1 边=直线**：跨区直线在骨架上呈毛线团（已调淡），是既定简版；道路聚合/高速/正交圆角是 M3 的活。
4. **增量档主导包标签**：`Community.PackageIDs` 主导优先序在全量 Compute 内存产物正确；增量回读经 `readExistingLayout` 重建为字典序（PackageIDs 不持久化），标签主导性在增量重产时可能回退字典序——M1 可接受，M2/M3 若需可加持久化字段。

## 留给后续切片的对接

- **M2（MapLibre 渲染）**：直接消费 `layout.Result`——世界坐标（`Nodes`/`Blocks.Rect`）+ 社区区域（`Communities.Bounds` + 主导包标签）+ 直线边（`EdgeRoutes`）。转 GeoJSON + Tippecanoe/复用瓦片 + MapLibre 样式（区填充/楼符号/路线层/标签碰撞）。世界已有界、居中可由相机处理。
- **M3（道路层）**：把 `EdgeRoutes` 直线升级为正交/曲线道路 + 社区间高速（`CrossCommunity` + `CommunityA/B` 已标）+ 边聚合/bundling + LOD 道路密度；卡片 treemap 打包（恢复卡片零重叠契约，`validate.go` 可加回该项）。
- **接口稳定点**：`Layouter`（ForceGraph/ForceLayout）+ `Result` 是布局↔UI 契约；UI 换皮（配色/卡片/边画法/交互）不触底层几何。
