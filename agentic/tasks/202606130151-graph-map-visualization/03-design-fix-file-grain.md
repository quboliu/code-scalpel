# 方案设计——布局输入收敛到文件级 + 符号边上卷

## 目标

只修**布局输入粒度**：楼 = File 节点，区 = Louvain-on-file-graph，符号不定位；符号间边上卷到所属文件之间。不碰 UI / MapLibre / forcemap CLI。验收 = 真实规模骨架是合理地图。

## 候选方案对比

1. **改公共 reader 只读 File+Package**：会丢掉符号节点与结构边，无法做边上卷（calls/imports 都在符号/包级），文件图退化成 483 孤点 → 483 单点区，不聚类。否决。
2. **只丢 `nofile:` 伪键街区**：只在「符号 file 为空」假设下成立；若真实是「符号 file 与 File 节点不一致」则失效，不够稳健。否决。
3. **（选定）布局图构建处锚定 File 节点 + 符号→文件归属 + 边上卷**：File 节点定义楼；符号经「主路 file 键匹配 → 回退结构边包含链」归属到文件；归属不到的符号丢弃（不成楼、不上卷）；符号间边按归属上卷到文件级。对「符号有 file / 无 file / file 不一致」全场景稳健。选定。

## 最终方案（compose.go 为主，types.go 接线）

### 1. `buildFileGraph` 重构（楼 = File 节点）

- **Pass 1 分区**：Package/Module → 区标签候选；File → 建文件街区（键 = `canonicalFile(fileNode)`，记 `fileKeyByNodeID[fileNodeID]`）；其余 → 符号，暂存。
- **结构边父表** `parentOf[child]=parent`：取 `SemanticClass(kind)=="structure"`（CONTAINS/DECLARES/DEFINES）的边，source=父、target=子；冲突取字典序最小父（确定性）。
- **Pass 2 符号归属**：
  - 主路：`canonicalFile(symbol)` 命中某 File 街区键 → 归属；
  - 回退：沿 `parentOf` 上溯（带深度上限 + 防环），遇到 File 节点 → 归属到其街区键；
  - 都不中 → **丢弃**（不成楼、不进力导向、边不上卷）。
- **边上卷**：每条边两端用 `fileKeyOf(node)`（File→自身街区键、符号→归属街区键、包→跳过）映射；`sf=="" || df=="" || sf==df` 跳过（结构边天然自环被丢）。其余沿用旧有有向/无向聚合 + 排序（确定性）。
- `fileGraph` 增 `symbolFile map[symbolID]fileKey`（供社区映射）。

### 2. `mapForceLayout`（符号不定位）

- 删除符号定位循环——`Result.Nodes` 只含 **File 节点（LevelFile）+ 包节点（LevelCommunity）**，**无 LevelSymbol**。
- 社区内外权重改用 `nodeCommunity`（File+符号+包→社区），让符号间边正确计入内外权重。

### 3. 社区聚合一致化

- 新增 `buildNodeCommunity(fg, fileCommunity)`：File 节点 + 符号（经 symbolFile）+ 包（经 dominantCommunityByPackage）→ 社区。
- `aggregateCommunityEdges(edges, nodeCommunity)`：按 nodeCommunity 把原始边端点映射到社区，保留逐语义类粒度（不丢精度）。包 import 边仍计入（包归主导社区）。

### 4. Deleted 处理

- `layout.Node` 增 `Deleted bool`；`readGraph` 跳过 Deleted（与 reader 的 Cypher 过滤构成纵深防御，并让 layout 层 fixture 可自洽测试 Deleted 排除）。
- item 4：`GetProjectGraph` 各 UNION 分支补 `AND NOT n:Deleted`，避免渲染/状态读取浮出 stale `layout_x`。

### 5. Stats

- `countFiles` 改为统计 File 节点（楼）。`NodeCount` 仍为语义节点总数。

## 兼容性 / 不丢功能

- `GetLayoutCommunities` / `WriteLayout` / `produceTiles`（方案二瓦片链）/ `version.go` 增量档：输入/输出契约不变（仍是 Nodes/Communities/Blocks/EdgeRoutes/Aggregates）。
- 良构 fixture（File + file 对齐符号）行为不变：符号走主路归属，文件级边与旧版一致；区别仅符号不再定位（这些测试不消费 `Result.Nodes` 的符号）。

## 实施切片

单切片（垂直）：compose.go + types.go 接线 + 单测改造 + 真实型 fixture + skeleton 增强 + GetProjectGraph Deleted 过滤。

## 回滚

`git revert` 本次 commit 即回到旧 buildFileGraph（不依赖 schema/数据迁移，纯计算路径）。

## 验证方案

- 单测 `TestComputeFileGrainExcludesSymbols`（新）：真实型图（≥400 文件 / ~150 包 / 跨包边 + 符号空 file + Deleted），断言：只摆 file/区、无 level3、世界有界、区数几十~百级、社区不重叠、确定性、Deleted 不定位。**red-on-old / green-on-new**（git stash 验证 red）。
- `go test ./pkg/graph/layout/... ./pkg/graph/maptile/... ./tests/graphtest/...`。
- skeleton（真实 forcemap CLI）：`buildDogfoodGraph` 注入符号（空 file + DECLARES）+ Deleted，重生成 `skeleton.png`，打印 level 分布 / 世界尺寸 / 区数 / 标签 / 确定性。
- 不碰 live docker 栈；live 真实验收由 Fable 做。
