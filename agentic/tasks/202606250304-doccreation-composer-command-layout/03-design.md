# 设计方案

## 候选方案

### 方案 A：只移动 `buildGoalWithCommandPrompt`

优点是 diff 最小。缺点是 command payload、adapter 与 prompt 注入被拆散，Locality 仍然不足。

### 方案 B：新增 `references_commands.go`，移动 command 类型、adapter 与 prompt helper

优点是 command 的 JSON 负载、adapter、prompt 注入集中，`references.go` 更聚焦。缺点是 `references_commands.go` 文件名仍带 `references_` 前缀，但与现有 reference split pattern 一致。

### 方案 C：创建更大的 `composer_commands.go` 并同时重命名测试

优点是名称更贴近领域。缺点是会扩大 diff，且当前仓库已有 `references_*` 的拆分模式。

## 最终方案

采用方案 B。

## 变更点

- 新增：`pkg/api/doccreation/references_commands.go`
- 修改：`pkg/api/doccreation/references.go`

移动符号：

- `CommandInvocation`
- `resolvedDocCommand`
- `hasDocSkillCommand`
- `toComposerCommandInvocation`
- `toResolvedDocCommand`
- `buildGoalWithCommandPrompt`

## Interface 与兼容性

函数名、类型名、JSON tag、参数、返回值和 package-private 可见性均保持不变。同 package 调用不变，external JSON Interface 无变化。

## 回滚方案

如验证失败，将移动符号放回 `references.go`，删除 `references_commands.go`，重新运行验证。

## 验证方案

- `gofmt -w pkg/api/doccreation/references.go pkg/api/doccreation/references_commands.go`
- `rg -n "CommandInvocation|resolvedDocCommand|buildGoalWithCommandPrompt|toComposerCommandInvocation|toResolvedDocCommand|hasDocSkillCommand" pkg/api/doccreation`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server`
- `git diff --check`
