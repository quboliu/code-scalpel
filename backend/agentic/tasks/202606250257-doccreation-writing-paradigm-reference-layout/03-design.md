# 设计方案

## 候选方案

### 方案 A：保留现状

优点是零改动风险。缺点是 writing paradigm version 查询规则继续夹在 composer Adapter 文件里，Locality 差。

### 方案 B：新增 `references_writing_paradigms.go`，只移动 template version 查询

优点是切片小、风险低，并且让 writing paradigm reference 的可见性与 published pointer 规则集中。缺点是 `references.go` 仍保留 command prompt glue code，后续还可继续瘦身。

### 方案 C：同时移动 template version 查询与 `buildGoalWithCommandPrompt`

优点是 `references.go` 一次更瘦。缺点是 command prompt glue code 与 writing paradigm reference 不是同一 Module，合并在同一切片会降低验证定位清晰度。

## 最终方案

采用方案 B。

## 变更点

- 新增：`pkg/api/doccreation/references_writing_paradigms.go`
- 修改：`pkg/api/doccreation/references.go`

移动符号：

- `validateTemplateVersion`
- `findTemplateVersionWithDB`

## Interface 与兼容性

函数名、接收者、参数、返回值和 package-private 可见性均保持不变。同 package 调用不变，external Interface 无变化。

## 回滚方案

如验证失败，将两个函数放回 `references.go`，删除 `references_writing_paradigms.go`，重新运行验证。

## 验证方案

- `gofmt -w pkg/api/doccreation/references.go pkg/api/doccreation/references_writing_paradigms.go`
- `rg -n "validateTemplateVersion|findTemplateVersionWithDB" pkg/api/doccreation`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server`
- `git diff --check`
