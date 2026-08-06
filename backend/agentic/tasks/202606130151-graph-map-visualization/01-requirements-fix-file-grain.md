# 需求分析——M1 布局文件级粒度修复

## 背景

M1 力导向 + 社区聚类布局已合 main，但在 live 真实 dogfood 图上崩：被定位 42078 节点（含 level3 符号 31709），世界 197848×142845，17805 个区。M1 验收 fixture 是纯 File 节点（无符号/无 Deleted），骗过了验收。

## 目标

只修**布局输入粒度**：楼 = File 节点；区 = Louvain 跑文件图；符号（z3）不定位；符号间边上卷到所属文件之间；排除 Deleted。

## 非目标

不碰 UI / MapLibre / forcemap CLI / 方案二瓦片链 / version.go 增量档语义。不改 produceTiles。

## 用户故事

作为查看代码地图的用户，我打开真实项目的地图时应看到一张**有界、按包聚类、几十~一百个区**的城市图（楼 = 文件），而不是 19 万尺度、上万微簇、塞满符号点的毛线团。

## 输入输出

- 输入：Neo4j 代码图（File + Package + 符号 + 结构/调用边，含 :Deleted 墓碑）。
- 输出：`layout.Result`——只摆 File 节点（LevelFile）+ 包节点（LevelCommunity）；符号不定位；社区 = Louvain-on-file-graph；社区间/内边路由按文件级上卷。

## 影响范围

`pkg/graph/layout`（compose.go / types.go）、`pkg/graph/neo4j/client.go`（GetProjectGraph Deleted 过滤）、相关单测 + skeleton fixture。reader（layout.go）不改语义。

## 约束

- 确定性固化（同输入同输出）。
- 不丢功能：GetLayoutCommunities / WriteLayout / produceTiles / 增量档不崩。
- 不碰 live docker 栈；验证 go build/test + Node CLI 本地 + skeleton；live 真实验收由 Fable 做。

## 风险

- 改布局图构建可能影响增量复用判定（symbol-only 变更敏感度下降）——评估为可接受（符号不定位，symbol-only 变更本就不改文件级几何）。
- 良构 fixture 行为须不变（符号经主路归属到文件）。

## 验收

- 真实型 fixture（≥400 文件 / ~150 包 / 跨包边 + 空 file 符号 + Deleted）：只摆 file/区、无 level3、世界有界、区数几十~百级、社区不重叠、确定性、Deleted 不定位；red-on-old / green-on-new。
- skeleton（真实 forcemap CLI）重生成为合理地图；level 分布无 level3。
- `go build ./...` + `go test` 相关包全绿。
