# 方案设计

## 候选方案

### 方案 A：拆出 `templates.go`

新增 `pkg/api/doccreation/templates.go`，移动 Workbench template 列表、从 Draft 创建和模板 helper。

优点：locality 明确；调用点不变；现有测试直接覆盖；不新增浅 interface。

缺点：仍是 `doccreation` 包内 module，尚未拆为独立 package。

### 方案 B：合并到 `paradigm.go`

把 `ListTemplates`、`CreateTemplateFromDraft` 和 helper 放进现有 `paradigm.go`。

优点：都围绕 Document Template / writing paradigm。

缺点：`paradigm.go` 已承载范式库 CRUD / 发布 / 绑定文档等资产视图能力；Workbench 从 Draft 创建模板属于 doccreation 表面入口。混入会降低 `paradigm.go` locality。本轮不采用。

### 方案 C：抽出 Template repository/interface

新增 Template repository seam，封装查询和创建。

优点：理论上可替换 DB adapter。

缺点：当前只有一个 adapter，interface 会接近 GORM 事务实现本身，属于浅 module。本轮不采用。

## 最终方案

采用方案 A。新增 `templates.go`，移动：

- `templateUUIDPattern`
- `templateCitationMarkerPattern`
- `ListTemplates`
- `CreateTemplateFromDraft`
- `uniqueTemplateSlugWithDB`
- `generalizeTemplateMarkdown`
- `replaceFirstH1WithTemplateTitle`
- `sanitizeWorkbenchTemplateMarkdown`
- `slugifyTemplateSlug`
- `firstNonEmpty`
- `appendUniqueString`

保留：

- `templateRecommendation` 和 `planJSONWithTemplateRecommendation` 暂留在 Plan 逻辑附近。
- `findTemplateVersionWithDB` 暂留在 service helper 区，因 Proposal、Plan、source resolution 多处复用。
- `paradigm.go` / `distill.go` 行为不变。

## 实施切片

1. 创建任务文档。
2. 新增 `templates.go` 并移动目标代码块。
3. 从 `service.go` 删除相同代码，并移除不再需要的 `regexp` import。
4. `gofmt`。
5. 运行 doccreation 包测试、API/agent 相关测试、server build 与 diff 检查。
6. 补验证和交付文档，提交并推送。

## 接口 / 数据结构变更

无。

## 兼容性

- `Service.ListTemplates` / `Service.CreateTemplateFromDraft` 方法签名不变。
- Template visibility 查询仍使用原 assets scope。
- DLP redaction 调用参数不变。
- `paradigm.go`、`distill.go` 对 helper 的包内调用不变。

## 回滚方案

如验证失败，将 `templates.go` 中移动的代码块移回 `service.go`，删除 `templates.go`，恢复 import。没有数据和接口变更，回滚只影响文件布局。

## 验证方案

- `gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/templates.go`
- `rg` 确认模板方法和 helper 位于 `templates.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
