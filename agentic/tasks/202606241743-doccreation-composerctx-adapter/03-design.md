# 方案设计

## 候选方案

### 方案 A：保留 type alias，仅补注释说明共享契约

优点：零行为风险。

缺点：没有增加 locality；共享 Module 的 interface 仍直接暴露到 Doc Workbench HTTP request 表面。

### 方案 B：本地 struct + adapter 转换

优点：Doc Workbench 拥有自己的 request interface；`composerctx` 只作为解析 implementation 出现在 adapter；未来共享 resolver 演进不会自动改变 doc surface。

缺点：需要少量转换 helper 和测试。

## 最终方案

采用方案 B。

定义本地类型：

```go
type Reference struct {
    Kind  string `json:"kind"`
    ID    string `json:"id"`
    Label string `json:"label,omitempty"`
}

type CommandInvocation struct {
    SkillSlug string `json:"skill_slug,omitempty"`
    Builtin   string `json:"builtin,omitempty"`
}
```

新增转换 helper：

- `toComposerReference(ref Reference) composerctx.Reference`
- `toComposerCommandInvocation(command *CommandInvocation) *composerctx.CommandInvocation`
- `toResolvedDocCommand(command *composerctx.CommandResult) *resolvedDocCommand`

`applyComposerContextToPlanReq` 返回 `*resolvedDocCommand`，只暴露 Doc Workbench 需要的 prompt。

## 实施切片

1. 在 `references.go` 将 type alias 改成本地 struct。
2. 新增 command/reference 转换 helper。
3. `applyComposerContextToPlanReq` 调 resolver 前显式转换 command，返回本地 command result。
4. 补 `references_test.go` 单元测试，覆盖 reference/command 字段透传。
5. 跑局部、共享 resolver 与宽回归。

## 接口与数据结构变更

- Go 内部类型变化：`doccreation.Reference` 与 `doccreation.CommandInvocation` 不再是 alias。
- HTTP JSON 不变。
- 数据库 schema 不变。

## 兼容性

旧客户端仍按原 JSON 发送 `references` / `command`。`composerctx` resolver 的 owner-scoped 与版本化写作范式兼容解析保持不变。

## 回滚方案

- 恢复 `type Reference = composerctx.Reference` 与 `type CommandInvocation = composerctx.CommandInvocation`。
- 删除新增转换 helper 与本地 command result。
- `applyComposerContextToPlanReq` 改回返回 `*composerctx.CommandResult`。

## 验证方案

- `rg -n "type Reference =|type CommandInvocation =" pkg/api/doccreation`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/composerctx`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
