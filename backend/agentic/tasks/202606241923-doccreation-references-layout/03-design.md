# 方案设计

## 候选方案

### 方案 A：新建 `reference_validation.go`

优点是文件职责单一。缺点是会把 Composer `@` 解析和引用校验拆成两个文件，阅读 Context attachment 链路仍需要跳转。

### 方案 B：合并到现有 `references.go`

把 `diagramReference` 和 source/template/diagram 校验 helper 移到 `references.go`。优点是 `@` 引用从接收、过滤、Plan effect 合并，到资产存在性/可见性校验和 diagram reference 水合都集中在一个 Module，locality 更好。缺点是 `references.go` 会变大，但仍在可控范围。

### 方案 C：同时移动 render/evidence 中的 diagram helper

可以进一步集中 diagram 相关逻辑，但会碰到 Proposal markdown 渲染和 evidence 生成，风险高于本轮目标。

## 最终方案

采用方案 B。

## 实施切片

1. 从 `service.go` 移动 `diagramReference` 到 `references.go`。
2. 从 `service.go` 移动 source/template/diagram 引用校验 helper 到 `references.go`。
3. 调整 imports。
4. `gofmt`。
5. 运行聚焦测试、相关包测试、server build 和 diff 检查。

## 变更点

- 修改文件：`pkg/api/doccreation/service.go`
- 修改文件：`pkg/api/doccreation/references.go`
- 新增任务文档：`agentic/tasks/202606241923-doccreation-references-layout/`

## 接口与数据结构变更

无。函数签名、类型名、错误值、SQL 和 asset visibility scope 均保持不变。

## 兼容性

同 package 内文件移动不改变外部 interface。所有调用者继续使用相同方法和类型。

## 回滚方案

如测试或构建失败，将移动代码放回 `service.go`，删除 `references.go` 新增 import，并重新运行 gofmt。

## 验证方案

- `gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/references.go`
- `rg` 检查目标类型和 helper 所在文件。
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- 删除可能生成的未跟踪 `server` 二进制。
- `git diff --check`
