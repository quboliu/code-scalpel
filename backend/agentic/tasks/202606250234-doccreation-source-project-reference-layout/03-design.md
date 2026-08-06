# 设计方案

## 候选方案

### 方案 A：保留现状

优点是零改动风险。缺点是 source project 校验规则继续夹在 composer Adapter 文件里，Locality 差。

### 方案 B：新增 `references_projects.go`，只移动 source project 校验

优点是切片小、风险低，并且让 `@项目` / source project 的权限与去重规则集中。缺点是 `references.go` 仍有写作范式版本读取，后续还需继续拆。

### 方案 C：同时拆出 source project 与 writing paradigm reference

优点是 `references.go` 一次性更瘦。缺点是本轮 diff 变大，失败定位不如方案 B 清晰。

## 最终方案

采用方案 B。

## 变更点

- 新增：`pkg/api/doccreation/references_projects.go`
- 修改：`pkg/api/doccreation/references.go`

移动符号：

- `validateSourceProjectIDs`
- `validateSourceProjectIDsWithDB`

## Interface 与兼容性

函数名、接收者、参数、返回值和 package-private 可见性均保持不变。同 package 调用不变，external Interface 无变化。

## 回滚方案

如验证失败，将两个函数放回 `references.go`，删除 `references_projects.go`，重新运行验证。

## 验证方案

- `gofmt -w pkg/api/doccreation/references.go pkg/api/doccreation/references_projects.go`
- `rg -n "validateSourceProjectIDs|validateSourceProjectIDsWithDB" pkg/api/doccreation`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server`
- `git diff --check`
