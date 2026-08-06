# 04 验证说明

## 文档信息

- Task ID: 202606110931-m1-s3-diagramset-visibility
- 需求标题: M1 S3 DiagramSet 可见性重建
- 日期: 2026-06-11
- 负责人: Codex

## 1. 验证计划

- 构建：`go build ./...`
- 测试：`go test ./internal/bootstrap/assetcore/... ./pkg/api/diagramset/... ./pkg/api/market/...`
- 静态搜索：`published_version_no` / `PublishedVersionNo` 零命中；diagramset / market 内 `source_kind` 不参与公开性谓词。

## 2. 实际验证结果

- `go test ./internal/bootstrap/assetcore/... ./pkg/api/diagramset/... ./pkg/api/market/...`
  - 首次直接运行失败：默认 `~/.cache/go-build` 在当前沙箱内只读。
  - 使用 `GOCACHE=/tmp/code-scalpel-gocache` 重跑通过：
    - `ok github.com/quboliu/code-scalpel/backend/internal/bootstrap/assetcore`
    - `ok github.com/quboliu/code-scalpel/backend/pkg/api/diagramset`
    - `ok github.com/quboliu/code-scalpel/backend/pkg/api/market`
- `GOCACHE=/tmp/code-scalpel-gocache go build ./...` 未通过，阻塞来自本任务足迹边界外：
  - `internal/bootstrap/migrate_markdown_templates.go:115:3`: `models.DocumentCollection` 已无 `Visibility` 字段。
  - `pkg/api/studio/service.go:200:9`: `models.DiagramSet` 已无 `PublishedVersionNo` 字段。
- 允许范围内旧字段搜索：
  - `rg -n "published_version_no|PublishedVersionNo" internal/models/diagram_set*.go internal/bootstrap/assetcore/step04*.go pkg/api/diagramset pkg/api/market/service.go pkg/api/market/service_test.go`
  - 结果：零命中。
- 用户指定全仓 grep 未通过，命中均在足迹边界外：
  - `internal/bootstrap/migrate_diagram_set_published_version.go`
  - `pkg/api/studio/service.go`
  - `pkg/api/studio/handler_test.go`
  - `pkg/agent/tools/drawtools/save_diagram_test.go`
  - `pkg/api/doccreation/service_test.go`
  - `pkg/api/drawchat/paradigm_inject_test.go`
  - `pkg/api/diagramparadigm/service_test.go`
- diagramset / market 公开性复合谓词检查：
  - `rg -n "source_kind.*published|published.*source_kind|source_kind.*visibility|visibility.*source_kind|source_kind.*public|public.*source_kind" pkg/api/diagramset pkg/api/market/service.go`
  - 结果：零命中。

## 3. 未覆盖风险

- 全量构建未闭环，原因是足迹边界外残留旧字段引用；当前交付不能宣称全仓完成。
- 全仓旧字段 grep 未闭环；需要后续获准修改边界外 studio / bootstrap / 测试夹具后才能达成用户原定门禁。
- step04 的 PostgreSQL DDL 未在真实 PostgreSQL 上执行，本任务按 S1 惯例仅用 sqlite 覆盖回填与断言逻辑。
