# 验证记录

## 代码结构验证

- 新增 `pkg/api/doccreation/references_writing_paradigms.go`。
- `validateTemplateVersion` 与 `findTemplateVersionWithDB` 已移动到新文件。
- `pkg/api/doccreation/references.go` 不再包含 writing paradigm / template version DB 查询 Implementation。
- `rg -n "validateTemplateVersion|findTemplateVersionWithDB" pkg/api/doccreation` 显示：
  - 定义位于 `references_writing_paradigms.go`。
  - 调用点仍在 `plans.go`、`presets.go`、`plans_generation.go`、`proposals.go`、`plans_template_recommendation.go`。

## 行为保持

本轮只移动 Implementation，未改变函数名、接收者、参数、返回值或错误语义。以下行为保持原样：

- `validateTemplateVersion` 仍通过 `s.db` 调用 `findTemplateVersionWithDB`。
- 查询仍从 `document_template_versions v` join `document_templates t`。
- Select 字段保持不变，仍填充完整 `templateVersionRecord`。
- `v.status` 与 `t.status` 仍要求 active。
- 可见性仍使用 `assets.ScopeFor(...).Visible(userID).PublishedPointerEquals("v.id").Gorm()`。
- 查询不到记录时仍以 `record.ID == uuid.Nil` 判定并返回 `ErrTemplateNotFound`。

## 自动化验证

| 命令 | 结果 |
| --- | --- |
| `gofmt -w pkg/api/doccreation/references.go pkg/api/doccreation/references_writing_paradigms.go` | 通过 |
| `rg -n "validateTemplateVersion|findTemplateVersionWithDB" pkg/api/doccreation` | 通过，定义与调用点符合预期 |
| `go test -count=1 ./pkg/api/doccreation` | 通过 |
| `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 通过 |
| `go build ./cmd/server` | 通过 |
| `rm -f server` | 通过 |
| `git diff --check` | 通过 |

## 结论

本切片验证通过。Writing paradigm reference 查询 Module 的 Interface 未变，Implementation 已从 composer Adapter 文件中拆出，Locality 更清楚，没有发现行为回归。
