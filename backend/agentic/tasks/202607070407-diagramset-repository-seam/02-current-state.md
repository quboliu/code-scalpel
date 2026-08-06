# 现状分析

## 当前实现位置

- `pkg/api/diagramset/repository.go` 已定义最终 `Repository` 接口，包含事务、CRUD、列表、版本、tag、embedding 和 vector search 所需方法。
- `pkg/api/diagramset/service.go` 的 `Service` 当前持有 `db *gorm.DB`，在 List、Get、ThumbnailRef、Create、Update、Delete、Fork、Search、applyPublishedSnapshotsForViewer、replaceUserTags 等路径内直接使用 GORM。
- `pkg/api/diagramset/versions_service.go` 直接使用 `s.db` 和事务内 `tx *gorm.DB` 创建版本。
- `pkg/api/diagramset/publish_service.go` 直接使用 `s.db.Transaction`，并在 helper 中使用 `tx *gorm.DB` 读写版本。
- `pkg/api/router.go` 当前用 `diagramset.NewService(r.db)` 构造服务。
- `pkg/api/diagramset/service_test.go` 多处用 `NewService(db)` 构造测试服务。

## 关键路径

- 普通读写：Service 先做业务判断，再直接发 GORM query。
- 版本创建：外层 `getMutableDiagramSet` 做快速检查，事务内 `SELECT FOR UPDATE`、`MAX(version_no)`、可选清默认版本、插入版本、同步主表。
- 发布/取消发布：事务内锁主表，校验 builtin / owner / expected version，再写主表发布状态。
- 发布快照：非 owner 读取已发布快照时通过 `published_version_id` 批量加载版本并覆盖响应中的 source / IR。
- 搜索：无 embedder 时走 SQL heuristic；有 embedder 时走 embedding query 后再按可见 scope 回表。

## 已知约束

- `Repository` 方法均要求 ctx，但 Service 现有方法没有 ctx 参数；需显式传 `context.Background()`。
- `vectorHit` 已在 `service.go` 内定义，Repository 实现应复用，不重复定义。
- `ThumbnailObjectStore`、queue、embedder 是独立 seam/依赖，不参与本次变更。

## 参考实现

- `pkg/api/generation/repository.go`
- `pkg/api/generation/repository_gorm.go`
- `pkg/api/generation/service.go`

既有 seam 形态是：Service 持有 Repository，构造函数接收 Repository，GORM 细节集中在 `repository_gorm.go`，Service 负责 sentinel error 映射和业务规则。
