# 交付总结：M7 地图级布局支线现状取证（豁免任务：纯分析）

**状态：已闭环（取证完成，详设待 M7 开工时基于本报告产出）**

任务目标：为 v2 M7（D10 地图级确定性布局）摸清前端渲染、后端子图接口、Neo4j 能力与预计算通道现状。subagent(Explore, sonnet) 完成。

## 关键发现

1. **前端双引擎**：`/codesets/[id]/graph` 按 `?engine=` 分流——默认 React Flow（V2，elkjs 分层布局 + 前端实时 Louvain `graphology-communities-louvain`），legacy G6（`worldLayout.ts` 已是前端确定性三层布局 Package→File→Symbol，非力导向）。布局全部在前端运行时算，**不持久化**。
2. **取数**：`GET /projects/{id}/graph?max_nodes=`（默认 500/上限 5000，前端拉 800），无分页，按标签比例采样。
3. **Neo4j 能力**：APOC 436 过程可用但**无社区检测**；**GDS 未安装**（compose 仅 apoc 插件），`gds.*` 不可用。节点属性无任何坐标/社区字段。
4. **可搭车的预计算通道**：`graph_insight_snapshots`（PG，键 `(project_id, version)`，version=Job.completed_at）由 worker 在分析成功后经 `InsightsPrebuilder` 接口异步触发（worker.go:351）+ API 侧 30s prewarm ticker——布局预计算可对称新增 `LayoutPrecomputer` 挂同一触发点；`WriteIRIncremental` 已返回精确变更集（NodesAdded/Modified/Removed），增量局部重排的输入现成。
5. **规模**：最大项目 114.7 万节点 / 209.9 万边（Joern 系 AST 级粒度），前五项目 7 万–114 万节点不等。

## 实施 M7 的关键约束（详设必须回应）

- **GDS 缺失**：社区检测建议 Go 服务层自实现 Louvain/Leiden（选项 B），免去 GDS 社区版限制与镜像变更；前端已有 Louvain 可作对照实现。
- **超大图**：百万级全图单层 Louvain 内存不可行——必须分层（Package 级社区 → 社区内 File 级 → Symbol 级）且只对可视层节点子集布局；「全图固化」与前端 `max_nodes=800` 采样的模型错位要在详设解决（坐标覆盖哪些层级）。
- **写入并发**：`WriteIR` 全量路径是清理+重写，会抹掉布局属性——布局只能挂分析完成后的触发链（顺序天然保证），且 `ClearProject` 需明确不豁免布局（重算即可）。
- **版本一致性**：布局版本键应对齐 insight snapshot 的 `(project_id, version)` 模式，避免「图谱已更新、坐标是上一版」的错帧。
- 新增坐标/社区属性需配 `(project_id, community_id)` 类索引。

完整报告（含全部文件:行号证据）见本次会话记录；M7 开工时以本文件为 02-current-state 的底稿。
