# 现状分析

## 当前实现位置

- `pkg/api/artifact/repository.go` 已存在 `Repository` 接口，包含 artifact service 所需的项目、产物、反馈、generation run、lexicon、artifact run、status、rerun 查询。
- `pkg/api/artifact/service.go` 当前 `Service` 持有 `db *gorm.DB`，并在多个方法里直接构造 GORM 查询。
- `pkg/api/artifact/rerun.go` 的 `latestAnalysisVersion` 与 in-flight 检查直接访问 `s.db`。
- `pkg/api/artifact/status.go` 的 latest code analysis、artifact runs by track、layout rebuild 计数直接访问 `s.db`。
- `pkg/api/router.go` 当前仍以 `r.db` 构造 artifact service。
- `pkg/api/artifact/service_m2_test.go` 多处以 `NewService(db, ...)` 构造 service，另有几处 `NewService(nil, ...)` 专门验证无 DB 依赖的路径。

## 关键查询清单

- 项目读取：`First(&project, "id = ?", projectID)`，由 Service 继续负责读/写权限判断。
- Artifact 读取：
  - 项目列表：按 `project_id` 过滤、3-level generation run preload、`created_at DESC`、分页。
  - 单 artifact：按契约走 `FindArtifactWithRelations`。
  - lineage：保留现有 recursive CTE，再用 ID 列表加载 4-level relations 并由 Service 恢复顺序。
- Feedback：按 artifact 计数与加载，`User` preload，`created_at DESC`。
- Report：加载 generation run 的 `DiagramSet`、`DiagramSetVersion`、`SourceJob`，并加载 context items。
- Lexicon：过滤、分页、facets、exports 都是纯查询，响应转换仍留在 Service。
- Product status：查询最新 code analysis job、analysis run、artifact runs、in-flight layout rebuild 计数。
- Rerun：查询最新成功 code analysis job，以及同 project/version/track 的 artifact run 冲突记录。

## 上下游

- Handler 与 DTO 继续调用现有 Service 方法，不变更 API 层签名。
- Router 只改变 artifact service 构造的第一个参数。
- Tests 只适配构造参数，不改变 fixture 或断言。

## 已知问题与约束冲突

当前 `getArtifactWithRelations` 代码包含 `GenerationRun.SourceJob` preload；已给定 `Repository` 契约和任务说明则明确要求 `FindArtifactWithRelations` 为 3-level，无 `SourceJob`。由于用户明确声明 `repository.go` 是最终设计契约，本次实现以该契约为准；需要 `SourceJob` 的 report 与 lineage 路径继续使用专门的 4-level repo 方法。
