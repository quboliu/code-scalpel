# 04 验证 — console-monitor-redesign

- 后端：timeseries 单测（sqlite 手写 DDL，分桶/钳位/窗口排除断言）过；`go build`/observability 包测试过；server 容器重建部署 health 200。
- 前端：tsc 自有错误 0；vitest 106 文件/530 测试全过；frontend 容器重建部署。
- live 截图验收（console error 0，new-tack.png / new-tasks.png）：
  - /tasks：六贴 KPI 全为真名真值（Running spark、Stalled 18 琥珀、Session success 100% 绿、Avg 1.6s、Tokens 25.1M spark）；14 天吞吐堆叠柱带图例与悬停；Job status 环（857 任务 98% success）；语言分布条；Worker 池；工具热点 Top8（search_entities 50% err 红标）——「Metric」占位与空态半屏问题清零。
  - /tack：运行时状态条（deepseek/deepseek-chat active · BAAI/bge-m3 1024 dims）；资产 KPI 六贴（54 工具/43 只读、22 技能、6 工作流、100 记忆、Hooks 0/0、Flags 3/5）；技能/工具分类分布条；记忆画像环+最常用列表；最近变更流——六张导航摆设卡清零。
