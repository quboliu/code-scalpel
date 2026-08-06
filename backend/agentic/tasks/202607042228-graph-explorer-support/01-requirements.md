# 01 需求（S 级，简化）— graph-explorer-support

task-id：`202607042228-graph-explorer-support`（分支 `feat/graph-explorer-support`，基于 feat/studio-nodes）

前端探索器（前端仓 task 202607042205-graph-explorer-fusion）落地过程中暴露的两个后端配套项：

1. **search 端点慢**：live 实测 `GET /graph/search` 稳定 ~1.5s——`SearchEntities` 用 CONTAINS 全标签扫描 + 全量排序，而 `entity_fulltext` 全文索引早已存在却未被使用。改为全文索引优先（毫秒级、按相关度排序、末词前缀通配支持边输入边搜），CONTAINS 保留为索引缺失/词中缀查询的兜底。
2. **社区钻取缺端点**：探索器冷启动是社区总览，双击社区需要「取该社区 top-degree 成员 + 成员间边」的子图端点。新增 `GET /graph/communities/:communityID/members?limit=`（默认 60、钳位 200，elementId 空间，复用 GetSubgraphByEntityIDs 补边，embedding 剥离与六件套一致）。

验收：单测过；部署后 search 时延 < 200ms；members 对 demo 项目返回真实成员子图。
