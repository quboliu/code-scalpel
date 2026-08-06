# 现状分析——M1 布局在真实数据上崩（文件级粒度 bug）

## 触发背景

M1 力导向 + 社区聚类布局已合 main（commit 0485f412），但在 live 真实 dogfood 图（来自 live Neo4j）上崩：

- 被定位 42078 节点，其中 **level3 符号 31709**（Function/Method/Field…）、**level2 文件仅 483**、level0 包 193。
- 世界尺寸 **197848 × 142845**（爆炸）、**17805 个区**（应是几十~一百级）。
- M1 的验收 fixture（`skeleton_test.go`）只造 519 个 **纯 File 节点**、零符号、零 Deleted，因此从未触发符号路径，骗过了验收。

## 关键路径与根因

布局管线：`neo4j.LayoutPrecomputer.ComputeProjectLayout` → `layout.Compute`（types.go）→ `buildFileGraph`（compose.go）→ Louvain（louvain.go）→ forcemap CLI → pack → `mapForceLayout` → `WriteLayout`。

### 根因（确认）

`pkg/graph/layout/compose.go` 的 `buildFileGraph`（旧版）把**任意非包节点按 `canonicalFile(n)` 分街区**：

```go
fileID := canonicalFile(n)   // 符号若 file 属性为空 → "nofile:" + n.ID（每个符号唯一）
g := groups[fileID]
...
if n.Kind == KindFile { g.fileNode = &nn } else { g.symbols = append(...) }
```

真实 Neo4j 里大量符号节点的 `file` 属性无法对齐到 File 节点的文件键（空或不一致），于是 `canonicalFile` 退化成 `"nofile:" + 符号ID`，**每个符号自成一个街区（楼）**。这些 ~3.2 万个伪街区被 `buildForceGraph` 全量喂给 Louvain + forcemap：

- Louvain 在 3.2 万节点上跑 → 17805 个微簇；
- forcemap 在 3.2 万节点上铺开 → 世界 19 万 × 14 万。

而真实文件/包数其实是 483 文件 / 193 包，与 fixture（519 文件 / 65 区）同量级——**只要布局输入限制为文件级，真实数据就会和 fixture 一样干净**。

`mapForceLayout` 还对每个符号写一个 `PositionedNode{Level: LevelSymbol}`，于是 31709 符号被定位（level3）。

## Reader 共享性核查

`readLayoutNodesPage` / `readLayoutEdgesPage`（`pkg/graph/neo4j/layout.go`）**仅被 `layoutProvider` 消费**（grep 确认无其他调用方）。即便如此，边上卷需要符号节点 + 结构边在场，故选择**不改公共 reader**，把文件级过滤 + 边上卷做在布局图构建处（compose.go），语义最内聚（详见设计文档）。

## Schema 取证（writer / 分析器）

- File 节点：`writer.go:523-542` 写 `file = location.FilePath`。
- 符号节点：同一写入路径，**有 Location 时**也带 `file`；但真实数据里符号 file 与 File 节点文件键对不齐（即崩的直接原因）。
- 结构边：`CONTAINS`（Package→File、File→Class）、`DECLARES`（File→Symbol）、`DEFINES`（Class→Method）表达 File→符号 的包含层级——可作为符号→文件归属的权威回退。
- Package 节点：`id = "pkg:<path>"`、`qualified_name = <path>`，无 `file`。

## 旧 Deleted 残留（item 4）

- 布局输入：reader 已 `WHERE NOT n:Deleted`，输入层已排除。
- 渲染/状态读取：`pkg/graph/neo4j/client.go` 的 `GetProjectGraph`（legacy 节点图视图）读 `layout_x` 但**未排除 :Deleted**，会让已删节点带 stale `layout_x` 浮出。需在该查询补 `AND NOT n:Deleted`。

## 受影响测试盘点

- `pkg/graph/maptile/builder_test.go`、`tests/graphtest/layout_test.go`、`pkg/graph/layout/layout_test.go:TestComputeDeterministic`：fixture 为 **File 节点 + file 对齐的符号**，符号走主路归属到文件，行为不变（仅符号不再被定位，而这些测试不读 `Result.Nodes` 的符号）。
- `pkg/graph/layout/layout_test.go` 的两处增量测试用**裸 Function 当楼**（无 File 节点），需改造为 File 节点（详见设计文档）。`TestRelayoutTierNoneOnEmptyDiff` 走空 diff 提前返回，不受影响。
