# M1 S5 fork 统一验证

## 实际执行

- `GOCACHE=/tmp/go-build go test ./internal/bootstrap/assetcore/... ./pkg/api/diagramset/... ./pkg/api/doccollection/... ./pkg/api/doccreation/... ./pkg/api/diagramparadigm/... ./pkg/agent/... ./pkg/routine/...`
  - 首次失败点：Routine 源结构体误解引用、SQLite `DROP COLUMN IF EXISTS` 不兼容、forkguard UUID 扫描不兼容 SQLite text、部分测试 DDL 缺 `forked_from_id` / `published_version_id`。
  - 修复后通过。
- `GOCACHE=/tmp/go-build go build ./... && GOCACHE=/tmp/go-build go test ./...`
  - 首次失败点：`pkg/api/drawchat` 测试夹具缺 `diagram_templates.published_version_id`。
  - 修复后通过。
- grep 清残留：
  - `forked_from_document_id|forked_from_diagram_set_id|forked_from_template_id|ForkedFromDocumentID|ForkedFromDiagramSetID|ForkedFromTemplateID`：无匹配。
  - `forked_from_revision_id|ForkedFromRevisionID`：无匹配。
  - Routine 旧字段形态：无匹配。

## 结论

构建、全量测试、旧字段残留检查均已通过。未跑 git / docker，符合用户约束。
