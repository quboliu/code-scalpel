# 交付总结与闭环——M1 布局文件级粒度修复

## 一句话

把布局输入从「全节点（含符号）」收敛到「文件级（楼 = File 节点）+ 符号边上卷」，根治真实数据上「符号各自成楼喂爆 Louvain/forcemap → 世界 19 万、1.7 万微簇」的崩溃；符号不再定位（无 level3），区数回到几十~百级、世界有界。

## 根因确认

`pkg/graph/layout/compose.go` 旧 `buildFileGraph` 把任意非包节点按 `canonicalFile(n)` 分街区。真实 Neo4j 里符号 `file` 属性对不齐 File 节点文件键 → `canonicalFile` 退化成 `"nofile:"+ID`（每符号唯一）→ 每符号自成一栋楼，全量喂 Louvain + forcemap → 区数/世界爆炸。`mapForceLayout` 又对每符号写 LevelSymbol 定位（level3）。

red-on-old 取证：同 fixture 跑旧 `Compute` → 定位 900 个 level3 符号、区数 600（fixture 150 包）。

## 修法位置（文件:行为）

- `pkg/graph/layout/compose.go`
  - `buildFileGraph` 重构：楼只来自 File 节点；包单列；符号经「主路 file 键匹配 → 回退结构边包含链上溯」归属到 File 街区，归属不到则丢弃（不成楼/不上卷/不定位）；边按 `fileKeyOf` 上卷（File→自身键、符号→归属键、包→跳过、自环丢弃）。`fileGraph` 增 `symbolFile`。
  - 新增 `buildContainmentParents`（CONTAINS/DECLARES/DEFINES → child→parent，确定性最小父）、`attributeSymbolFile`（主路+回退+防环）、`buildNodeCommunity`（File+符号+包→社区）。
  - `mapForceLayout` 删除符号定位循环（无 level3）；内外权重改用 `nodeCommunity`。
  - `buildCommunityStats` 改用 `nodeCommunity` 算内外权重。
- `pkg/graph/layout/types.go`
  - `Node` 增 `Deleted bool`；`readGraph` 跳过 Deleted（纵深防御 + 可测）。
  - `aggregateCommunityEdges(edges, nodeCommunity)` 改签名（按社区映射，保逐语义类粒度，含包 import 边）。
  - `Compute` 接线 `nodeCommunity`；`countFiles` 改为统计 File 节点。
- `pkg/graph/neo4j/client.go`
  - `GetProjectGraph` 各 UNION 分支补 `AND NOT n:Deleted`（item 4：渲染/状态读取忽略 stale Deleted layout_x）。

## 边上卷到文件级怎么做

符号→文件归属（symbolFile）：主路 = 符号 `file` 键命中某 File 街区；回退 = 沿结构边（CONTAINS/DECLARES/DEFINES）包含链上溯到 File 节点（File→Class→Method 多级，带深度上限 + 防环）。然后每条边两端用 `fileKeyOf` 映射到文件键，`sf==df` 自环丢弃，其余按 (源文件,目标文件,语义类) 有向聚合 → 无向求和喂 Louvain/forcemap，有向喂边路由；跨社区者标 cross_community。Deleted 两端因 readGraph 已剔除而自然排除。

## 文件级过滤放在哪 / 为何不污染公共 reader

放在**布局图构建处 compose.go**，不改 reader（`readLayoutNodesPage`/`readLayoutEdgesPage`）。原因：① reader 已确认仅 `layoutProvider` 消费，但边上卷必须看到符号节点 + 结构边，若 reader 只读 File+Package 会丢连通、文件碎成孤点；② 过滤/上卷是布局语义，内聚在 layout 包最合适；③ reader 保持「读全量活节点」的中立语义，零回归风险。

## 真实型 fixture 自检采样值

`TestComputeFileGrainExcludesSymbols`（150 包 / 450 文件 / 空 file 符号经 DECLARES / 跨包连通只来自符号边 / 5 Deleted）：

| 指标 | 值 |
| --- | --- |
| level 分布 | file=450, community=0, **symbol=0（无 level3）** |
| 区数 | 150（≈ 包数，非 17805） |
| 世界尺寸 | 11992 × 10729（有界） |
| 区标签 | pkg/000…（包名） |
| 跨社区边 | 149（符号边上卷成功） |
| Deleted | 不定位 |
| 社区重叠 | 0（Validate 保证） |
| 确定性 | 两次 Compute 定位+社区逐一致 |

skeleton（真实 forcemap CLI，1567 节点含符号+Deleted）：世界 16682×21838、区 65、level file=519/symbol=0、区标签全包名、重叠 0、高速 559/1083、确定性 3× 一致。

## skeleton.png

`agentic/tasks/202606130151-graph-map-visualization/skeleton.png`（2400×1600，多区聚类城市图，无毛线团爆炸）。

## 自评风险

- 增量档 symbol-only 变更敏感度下降（符号不在 Result.Nodes，affectedCommunities 无法经符号 id 标记）——可接受：符号不定位，symbol-only 不改文件级几何；全量 Compute 路径正确；DecideRelayout 的 overlap/包结构差仍兜底。
- 符号归属依赖 `file` 主路或结构边回退；若真实数据既无 `file` 又无结构边，则该符号丢弃（不上卷）——退化为「该符号边不进图」，不会崩、不会爆炸，只是少一条文件级边。
- 区数随聚类参数浮动（gridLayouter 下 ≈ 包数；真实 forcemap 下 65）——均在几十~百级合理区间，非根因。

## 闭环结论

布局输入收敛到文件级 + 符号边上卷已 land，单测 red-on-old/green-on-new、skeleton（真实 CLI）有界合理、确定性固化、无功能丢失。live 真实图（42078 节点）端到端验收移交 Fable 在 live 栈做。
