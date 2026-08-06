# 验证说明——M1 布局文件级粒度修复

## 构建

- `go build ./...` 全绿。
- `go vet ./pkg/graph/layout/... ./pkg/graph/maptile/... ./pkg/graph/neo4j/... ./pkg/api/graph/... ./tests/graphtest/...` 无告警。

## 单测

- `go test ./pkg/graph/layout/ ./pkg/graph/maptile/ ./tests/graphtest/ ./pkg/graph/neo4j/ ./pkg/api/graph/` 全绿。
- 新增 `TestComputeFileGrainExcludesSymbols`（真实型 fixture：150 包 / 450 文件 / 每文件 2 空 file 符号经 DECLARES 归属 / 跨包连通只来自符号边 / 5 Deleted 文件+符号）：
  - 被定位 level 分布：**file=450、community=0、symbol=0**（无 level3）；
  - 区数 = **150**（≈ 包数，几十~百级，非 17805）；
  - 世界 **11992 × 10729**（有界）；
  - 跨社区边 = 149（符号边成功上卷到文件级）；
  - Deleted 节点不定位；
  - 两次 Compute 定位节点 + 社区逐一致（确定性）。

## red-on-old 取证（bug 复现）

`git stash` 还原旧 buildFileGraph 后，临时 `TestZZOldReproSymbolExplosion`（同 fixture）跑旧 `Compute`：

```
[OLD-repro] positioned file=450 symbol(level3)=900 regions=600 (live files=450, packages=150)
```

旧代码把 900 个空 file 符号各自当楼定位（level3）、区数 600（远超 150 包）。新 `TestComputeFileGrainExcludesSymbols` 断言 `symbol==0`、`区数<450`，故在旧代码上必 red、修复后 green。临时文件已删，stash 已 pop。

## skeleton（真实 forcemap CLI，gated）

`buildDogfoodGraph` 注入符号（空 file + DECLARES）+ 5 Deleted 后，用真实 Node `ngraph.forcelayout` CLI 跑：

```
dogfood graph: 1567 nodes 2126 edges（含符号 + Deleted）
world bounds: [240,240]..[16922,22078]  (size 16682 x 21838)   ← 有界
communities(regions): 65                                        ← 几十~百级
nodes positioned: 519  files: 519
level 分布: file=519  community=0  symbol=0                      ← 无 level3
region c0000 label="pkg/agent" nodes=171
region c0001 label="internal/bootstrap" nodes=129
region c0002 label="internal/models" nodes=126
...（区标签均为包名）
community region overlaps: 0
cross-community edges (highways): 559 / 1083
```

确定性：skeleton 内置 3 次 Compute coord hash 一致。契约 `layout.Validate`（有限 + 社区不重叠 + 卡片含区 + 边连通）通过。重生成 `skeleton.png`（2400×1600，呈清晰多区聚类城市图，无毛线团爆炸）。

## 未做 / 移交

- live 真实图（live Neo4j 42078 节点）端到端验收由 Fable 在 live 栈做（铁律：dev-time agent 不碰 live docker 栈）。
- 增量档 symbol-only 变更敏感度下降为已知可接受取舍（符号不定位，symbol-only 不改文件级几何；全量 Compute 路径不受影响）。
