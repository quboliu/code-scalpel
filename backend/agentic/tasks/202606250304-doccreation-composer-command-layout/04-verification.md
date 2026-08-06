# 验证记录

## 代码结构验证

- 新增 `pkg/api/doccreation/references_commands.go`。
- command 类型与 helper 已移动到新文件：
  - `CommandInvocation`
  - `resolvedDocCommand`
  - `hasDocSkillCommand`
  - `toComposerCommandInvocation`
  - `toResolvedDocCommand`
  - `buildGoalWithCommandPrompt`
- `pkg/api/doccreation/references.go` 不再包含 command prompt 注入 Implementation。
- `rg -n "func hasDocSkillCommand|type CommandInvocation|type resolvedDocCommand|func buildGoalWithCommandPrompt|func toComposerCommandInvocation|func toResolvedDocCommand" pkg/api/doccreation` 显示定义均位于 `references_commands.go`。

## 行为保持

本轮只移动 Implementation，未改变类型名、函数名、JSON tag、参数、返回值或文案。以下行为保持原样：

- `CommandInvocation` JSON 字段仍为 `skill_slug` 与 `builtin`。
- `toComposerCommandInvocation(nil)` 仍返回 nil。
- command adapter 仍保留 `SkillSlug` 与 `Builtin`。
- `buildGoalWithCommandPrompt` 对空白 prompt 仍原样返回 goal。
- 非空 prompt 仍以 `【命令指令】...【创作目标】` 格式注入 goal。
- `CreatePlan` 中的 command prompt 注入顺序未改变。

## 自动化验证

| 命令 | 结果 |
| --- | --- |
| `gofmt -w pkg/api/doccreation/references.go pkg/api/doccreation/references_commands.go` | 通过 |
| `rg -n "CommandInvocation|resolvedDocCommand|buildGoalWithCommandPrompt|toComposerCommandInvocation|toResolvedDocCommand|hasDocSkillCommand" pkg/api/doccreation` | 通过，定义与调用点符合预期 |
| `go test -count=1 ./pkg/api/doccreation` | 通过 |
| `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 通过 |
| `go build ./cmd/server` | 通过 |
| `rm -f server` | 通过 |
| `git diff --check` | 通过 |

## 结论

本切片验证通过。Composer command Module 的 Interface 未变，Implementation 已从 reference Adapter 文件中拆出，Locality 更清楚，没有发现行为回归。
