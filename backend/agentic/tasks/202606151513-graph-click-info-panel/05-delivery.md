# 交付总结：图谱点击详情面板

本任务已闭环。

## 实施内容

- 新增左侧图谱实体详情面板，统一承接 package、file、symbol 点击。
- package 面板展示包块信息、文件结构、文件数、岛屿数、分散度和符号数。
- file 面板展示文件符号、文件图统计和完整源码内容；对地图绝对路径做 `/source/` 前缀剥离后再请求文件内容。
- symbol 面板展示符号基本信息、入边/出边、相关节点、逐条路径说明和源码片段，并保留地图上的关系边高亮。
- 新增 `POST /api/v1/projects/:id/graph/map/insight`，按点击实体上下文懒生成说明并缓存。
- 新增 `graph_map_entity_insights` 表，按 `project_id + entity_kind + entity_key + context_hash` 缓存解释。
- LLM 可用时生成模型说明；不可用或失败时返回确定性 fallback，不阻塞面板。
- GeoJSON 符号补充 `startLine/endLine`，文件色块 `packageId` 统一使用已计算的 fallback package。

## 协作情况

已启动并接收子 agent 后端调研结果。其关键提醒是地图 `symbolId` 是 Neo4j 属性 `n.id`，不是 `elementId(n)`；本实现没有直接调用 `entity/:elementId/relations`，而是使用前端 GeoJSON 关系上下文生成说明，避开了 ID 空间不一致问题。

## 验证结论

单元测试、全量 Go 测试、TypeScript、前端测试、生产构建、部署健康检查和真实前端点击验证均通过。真实浏览器验证中，package/file/symbol 三类点击均能打开左侧信息框，symbol 关系路径说明和地图高亮同步生效，重复点击 package 命中缓存。

## 回滚说明

如需回滚，撤回本次代码即可停用新面板和新 API；新增表可保留，不影响旧代码路径。若只需临时停用模型生成，可让 LLM provider 不可用，端点会自动返回 fallback 说明。
