# 现状分析

相关既有决策：

- ADR 0021 要求地图级布局确定性，前端不现场布局。
- ADR 0023 要求 graph map 对齐真实地图心智，节点和道路是固化几何事实。
- ADR 0024 要求边只能通过统一 Road Network 表达，点击态复用 RoadSegment / RelationshipPath。

当前缺口在文件级几何：用户看到的文件色块来自 `territories.file`，但符号布局、seed rect、文件级路由和文件内 router 仍会从 `buildingRects` 或 `sl.seed` 推导几何。此前诊断与 Claude 评审均确认，`api/project/handler.go` 的符号偏左下不是前端错觉，而是后端坐标已经围绕旧 rect 聚集。

现有 ADR 没有直接规定“file province 与 building rect 冲突时谁是事实源”，因此需要新增 ADR。
