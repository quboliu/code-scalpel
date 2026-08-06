# 设计方案

## 方案选择

### 项目列表富字段

采用读时聚合优先：

- 在 `ProjectResponse` 增加 `analysis_status`、`analyzed_at`、`stats`、`file_count`、`languages`、`frameworks`、`has_tests`、`test_file_count`、`host`、`architecture`。
- 新增 `ListProjectsQuery` 承载过滤和排序参数，`ListWithQuery` 保留兼容 wrapper，实际委托到新查询函数。
- 主查询仍以 `projects` 表为主体，服务端过滤能用 SQL 低风险完成的先完成：语言、可见性、来源、名称、status、has_tests、host、min/max_entities、framework。
- 富字段聚合按返回页项目 id 批量读取：latest jobs、fingerprints、latest graph insight snapshot。聚合失败若是缺表/缺列，记录降级为空，不影响项目列表主体。
- sort 支持 `recent_updated`、`recent_analyzed`、`name`、`entities_desc`，先用可读性优先的 SQL 子查询排序。复杂 frameworks 排序不做。

### QA 拼接

- 把用于 delta 的读取函数改成保留原始字符串，只判断非空；只在错误、conversation id 等非 delta 场景需要 trim 时使用 trim。
- `askQuestionUnifiedJSON` 的 `delta` 分支调用保留空格的 helper。
- 增加单测模拟多个 delta：`"ZodError"`、`" is"`、`" a"`，断言答案为 `"ZodError is a"`。

### B1 id 桥

- 在 `query.FileGraphNode` 和 `neo4j.FileGraphNode` 增加 `StableID` 字段，JSON tag 为 `stable_id,omitempty`。
- `GetFileGraph` 的所有节点查询同时返回 `coalesce(n.id,'') AS stable_id`，adapter 原样映射。
- 保留 `ID` 为 element id，边源/目标不变，避免破坏图谱渲染。
- `GetFileDeclarations` 改为同时匹配声明节点自身 `e.file` 的精确/后缀路径；仍返回 `e.id` stable id。

## 实施切片

1. 落任务文档和命令记录。
2. 补 QA delta 拼接测试，修 `eventDataString` 使用方式。
3. 补 FileGraph stable id 映射测试，改 DTO、Neo4j 查询和 adapter；补 file-declarations handler/readmodel 测试。
4. 扩展项目列表 DTO/query/service/handler 和 tests，增加 auto-migrate 模型。
5. 跑相关 `go test`，修编译和测试问题。
6. 补验证与交付文档。

## 数据结构

- 不新增项目列。
- server AutoMigrate 增加 `models.ProjectFileFingerprint`，让 fingerprints 表在新环境可靠存在。
- 新增 DTO 结构仅体现在 API JSON 响应，不要求数据库回填。

## 降级行为

- 无最新 job：`analysis_status="none"`，`analyzed_at` 为空。
- 最新 job 为 pending/processing：`analysis_status="analyzing"`。
- 最新 job 为 success：`analysis_status="analyzed"`，优先使用 `completed_at`。
- 最新 job 为 failed/timeout：`analysis_status="failed"`。
- 无 fingerprints：`file_count=0`、`languages={}`、`has_tests=false`。
- 无 insight snapshot：`stats` 为零值，`frameworks=[]`，`architecture` 为零值。

## 回滚

- 若列表聚合导致性能或兼容性问题，可先保留 DTO 字段但关闭聚合调用，返回空统计。
- 若 `stable_id` 前端暂未消费，保留原 `id` 行为不影响旧功能。

## 验证方案

- `go test ./pkg/api/graph/...`
- `go test ./pkg/graph/query/neo4jstore/...`
- `go test ./pkg/api/project/...`
- 必要时补 `go test ./cmd/server` 或全量相关包编译。
