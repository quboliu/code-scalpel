# 05 交付总结

## 文档信息

- Task ID: 202606010235-diagram-publish-closure
- 需求标题: Diagram 发布闭环：published 指针、公共读快照、publish/unpublish 与并发保护
- 日期: 2026-06-01
- 负责人: Codex

## 1. 变更说明

本片完成 Diagram 后端发布闭环：新增 `diagram_sets.published_version_no`，扩展 public scope，新增 publish/unpublish API，并让非 owner 公共读用户发布图时返回 published version 的 `TemplateBody`，不再返回主表最新草稿 `source`。

## 2. 文件变更

- `internal/models/diagram_set.go`: 新增 `PublishedVersionNo *int`。
- `internal/bootstrap/migrate_diagram_set_published_version.go`: 新增启动期幂等迁移，补列、索引与复合 FK。
- `cmd/server/main.go`: AutoMigrate 后挂载 `MigrateDiagramSetPublishedVersion`。
- `pkg/api/diagramset/service.go`: 扩展 `publicScopeWhere`，新增 published 快照分流，公共用户图清掉未版本化 thumbnail，保留 thumbnail 代理 builtin-only。
- `pkg/api/diagramset/publish_service.go`: 新增 publish/unpublish 服务逻辑、父行锁、expected 并发校验、必要快照创建。
- `pkg/api/diagramset/versions_service.go`: 非 owner 只能读取 published version，避免版本列表泄漏草稿。
- `pkg/api/diagramset/dto.go`: 新增 `latest_version_no`、`published_version_no`、`has_unpublished_changes`，新增 publish request DTO。
- `pkg/api/diagramset/handler.go`: 新增 `POST /diagrams/:id/publish`、`POST /diagrams/:id/unpublish`，映射 404/403/409。
- `pkg/api/diagramset/service_test.go`: 新增发布快照、下架、并发、权限与 builtin 只读测试。
- `agentic/tasks/202606010235-diagram-publish-closure/*`: 本任务分析、设计、验证、交付与命令记录。

## 3. 迁移说明

- AutoMigrate 会根据 model 添加 nullable `published_version_no`。
- bootstrap migration 额外执行：
  - `ALTER TABLE diagram_sets ADD COLUMN IF NOT EXISTS published_version_no integer`
  - `CREATE INDEX IF NOT EXISTS idx_diagram_sets_published_version`
  - `CREATE UNIQUE INDEX IF NOT EXISTS idx_dsv_set_version`
  - `ALTER TABLE diagram_sets ADD CONSTRAINT fk_diagram_sets_published_version FOREIGN KEY (id, published_version_no) REFERENCES diagram_set_versions(diagram_set_id, version_no)`
- `published_version_no=NULL` 代表未发布/私有；builtin 仍靠 `source_kind='builtin'` 公开，不需要发布指针。

## 4. 核心实现

- 公共读分流：List/Get/Search 加载可见行后，若调用者不是 owner、且不是 builtin、且有 `published_version_no`，service 读取对应 `DiagramSetVersion`，用 `TemplateBody` 覆盖返回模型的 `Source`。owner 仍读取主表最新草稿；builtin 仍读取主表。
- 版本读收口：非 owner 对用户发布图只能 List/Get `published_version_no` 对应版本。
- publish：事务内 `SELECT FOR UPDATE` 锁父行；校验 owner 与非 builtin；校验 `expected_version_no == latest_version_no`，否则返回 `ErrVersionConflict`；若主表 source 尚未落成当前 latest version，则先创建不可变版本，再更新 `published_version_no`。
- unpublish：事务锁父行后清空 `published_version_no`，公共 scope 立即不可见。
- thumbnail：由于当前版本表没有 thumbnail 快照字段，非 owner published DTO 清空 thumbnail；无鉴权 thumbnail proxy 继续 builtin-only，避免草稿预览外泄。

## 5. 验证结果

- `GOCACHE=/tmp/codex-go-build /usr/local/go/bin/go test ./pkg/api/diagramset/...`: 通过。
- `GOCACHE=/tmp/codex-go-build /usr/local/go/bin/go build ./...`: 通过。
- 未执行 docker / compose / 网络操作。
- 未 commit。

## 6. 溢出与待 primary agent 判断

- `name`、`description` 尚无版本化快照字段；本片按要求保证 `source` 内容不外泄。若公共库元数据也必须冻结，需要后续扩展 version schema 或新增完整 published snapshot 表。
- published 用户图的 thumbnail 暂不公共展示，因为没有 published thumbnail 指针；这是隐私优先的保守处理。

## 7. 闭环结论

本任务已闭环：Diagram 发布指针、公共读快照、publish/unpublish、并发冲突、owner-only 与 builtin 只读均已实现并通过本地 Go 验证。Document、前端、docker 均未触碰。
