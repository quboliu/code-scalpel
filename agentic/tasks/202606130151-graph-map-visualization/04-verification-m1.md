# 04 验证（M1 布局地基：力导向 + 社区聚类）

分支：`worktree-agent-adc547fff5a855946`（隔离 worktree，绝不碰 live docker 栈）。

## 验证手段

按硬纪律：验证 = go build/test + Node CLI 本地跑 + 生成 skeleton.png（不重建 live worker、不连主栈）。

### 1. 构建

- `go build ./...` → exit 0（整模块编译通过：layout 核心 + forcemap 客户端 + worker 接线 + config + maptile + neo4j）。
- `go vet ./pkg/graph/layout/... ./pkg/graph/neo4j/...` → exit 0。

### 2. Go 单测（含 maptile / graphtest 契约 + 确定性）

`go test -count=2 ./pkg/graph/layout/... ./pkg/graph/maptile/... ./tests/graphtest/...` → 全 ok：

- `pkg/graph/layout` ok（Compute 确定性、增量复用、Louvain tie-break、SemanticClass）。
- `pkg/graph/maptile` ok（瓦片产线契约：低清容器=社区数、容器标签非空且为 community 层、z2 卡片/区内边路由带 arrow/语义类/端口、LOD 切分、确定性逐字节一致、`layout.Validate` 契约）。
- `tests/graphtest` ok（`AssertLayoutContract` → 新 M1 契约）。
- `-count=2` 两轮一致：Result 结构契约在力导向换引擎后完整保住。

### 3. Node CLI smoke（确定性铁律）

`node deployments/docker/layout-forcemap/test/smoke.js` → `smoke OK: 5 nodes, 2 communities, deterministic`：同输入两次产出逐字节一致；每节点有限局部坐标 + 社区归属；每社区正 bbox + 中心。

### 4. 裸骨架（M1 验收门，dogfood 真实数据）

`pkg/graph/layout/skeleton`（gated Go 测试）从本仓 Go 源建 dogfood 文件图（519 文件 / 1083 边，包内星形内聚边 + 真实 import 跨包边）→ 真实 forcemap CLI 子进程跑完整 `layout.Compute` → stdlib `image/png` 画裸骨架。

命令：

```bash
GRAPH_LAYOUT_FORCEMAP_SCRIPT=deployments/docker/layout-forcemap/index.js \
LAYOUT_SKELETON_OUT=agentic/tasks/202606130151-graph-map-visualization/skeleton.png \
LAYOUT_SKELETON_REPO=$PWD \
go test -v -run TestSkeleton ./pkg/graph/layout/skeleton/
```

产物：`agentic/tasks/202606130151-graph-map-visualization/skeleton.png`（点按簇着色 + 边细灰线 + 区淡色凸包，居中绘制）。

## 自检采样实际值（dogfood）

| 项 | 实测 | 判定 |
| --- | --- | --- |
| 世界 bounds | 16682 × 21838（压实后；未压实 78707 × 81519） | 有界、不离谱（远小于 ELK 时代 233k×136k） |
| 区数（社区/簇） | 65 | 几十级，< 102 包（强耦合包合并，不过碎） |
| 区标签样例 | `pkg/agent`、`internal/bootstrap`、`internal/models`、`pkg/agent/tools`、`pkg/api/doccreation`、`pkg/api/graph`、`pkg/analyzer/javajdt` | **是包名，不是类名** ✓ |
| 节点数 | 519 positioned / 519 files / 102 packages | = 文件数级（楼=文件） |
| 边路由 | 1083（cross-community 559 = 高速候选） | 文件级聚合直线 |
| 确定性 | Compute 跑 3 次坐标哈希一致；Node smoke 两次逐字节一致；go test -count=2 一致 | ✓ |
| 社区不重叠 | region overlaps = 0 | ✓（Go 去重叠打包 + 压实保证） |
| 契约 | `layout.Validate` 在 dogfood 上通过（有限 + 社区不重叠 + 卡片含于区域 + 边连通） | ✓ |

## 骨架判定（布局地基验收门）

裸骨架呈现：居中的紧凑「城市」，distinct 彩色城区（每个 = 一个包/社区，凸包淡色着色）、城区两两分离不重叠、耦合紧的城区相邻（核心包居中、叶子包外围）、淡色道路连通、世界有界。**符合「一张合理地图」**——力导向把耦合紧的文件聚近、聚类成区、区不重叠、世界有界、边走得通。

直线边的「毛线团」观感是 M1 既定简版（道路聚合/高速/正交圆角留 M3），已在骨架绘制中调淡以凸显城区结构；不影响布局几何契约。

## 不丢功能核对

- `GetLayoutCommunities` / `readExistingLayout` / `WriteLayout` / `replaceEdgeRoutes` / `produceTiles`：均只依赖 `Result` 结构（未变）与 `Layouter` 注入（已换 forcemap），编译通过 + maptile 契约测试绿。
- 方案二 `layout_rebuild` 异步链（`ComputeProjectLayout(Incremental)`）：签名未变，增量按社区复用（`composeIncrementalResult`/`merge*`）单测绿。
