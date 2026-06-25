# 验证记录

## 代码结构验证

- 新增 `pkg/api/doccreation/references_projects.go`。
- `validateSourceProjectIDs` 与 `validateSourceProjectIDsWithDB` 已移动到新文件。
- `pkg/api/doccreation/references.go` 不再包含 source project DB 查询 Implementation。
- `rg -n "validateSourceProjectIDs|validateSourceProjectIDsWithDB" pkg/api/doccreation` 显示：
  - 定义位于 `references_projects.go`。
  - 调用点仍在 `plans.go`、`presets.go`、`plans_generation.go`、`proposals.go`。

## 行为保持

本轮只移动 Implementation，未改变函数名、接收者、参数、返回值或错误语义。以下行为保持原样：

- 空输入返回 `[]string{}`。
- 输入 ID 使用 `strings.TrimSpace` 后按 UUID 解析。
- 非法 UUID 返回 `ErrInvalidRequest`。
- 重复 ID 按首次出现顺序去重。
- Project 查询仍使用 `assets.ScopeFor(...).Visible(userID).Gorm()`。
- 不可见或不存在的 Project 返回 `ErrProjectNotFound`。

## 自动化验证

| 命令 | 结果 |
| --- | --- |
| `gofmt -w pkg/api/doccreation/references.go pkg/api/doccreation/references_projects.go` | 通过 |
| `rg -n "validateSourceProjectIDs|validateSourceProjectIDsWithDB" pkg/api/doccreation` | 通过，定义与调用点符合预期 |
| `go test -count=1 ./pkg/api/doccreation` | 通过 |
| `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 通过 |
| `go build ./cmd/server` | 通过 |
| `rm -f server` | 通过 |
| `git diff --check` | 通过 |

## 结论

本切片验证通过。Source project reference 校验 Module 的 Interface 未变，Implementation 已从 composer Adapter 文件中拆出，Locality 更清楚，没有发现行为回归。
