# 方案设计

## 候选方案

### 方案 A：移动所有 evidence/provenance helper 到 `evidence.go`

把证据 JSON、citation footnotes、fallback label、namespace chain helper 统一移动。优点是一个文件即可理解 Revision provenance 相关纯逻辑；缺点是 `proposalNamespaceChain` 名称带 Proposal，但它实际服务 provenance metadata，可以接受。

### 方案 B：只移动 citation footnote helper

改动更小，但 `generationEvidenceRefs` 仍留在 `service.go`，证据链路依旧分散。

### 方案 C：把 render helper 和 evidence helper 一起移动

可以大幅缩小 `service.go`，但会同时触碰 Proposal markdown 生成和 evidence 两个概念，切片过大。

## 最终方案

采用方案 A。

## 实施切片

1. 新增 `pkg/api/doccreation/evidence.go`。
2. 从 `service.go` 移动 evidence/provenance helper。
3. 调整 imports。
4. `gofmt`。
5. 运行聚焦测试、相关包测试、server build 和 diff 检查。

## 变更点

- 新增文件：`pkg/api/doccreation/evidence.go`
- 修改文件：`pkg/api/doccreation/service.go`
- 新增任务文档：`agentic/tasks/202606241927-doccreation-evidence-layout/`

## 接口与数据结构变更

无。函数签名、JSON key、fallback 文案和 citation id 生成规则保持不变。

## 兼容性

函数仍在 `doccreation` package 内；调用者无需改动。

## 回滚方案

如测试或构建失败，删除 `evidence.go`，把代码搬回 `service.go` 并恢复 imports。

## 验证方案

- `gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/evidence.go`
- `rg` 检查目标函数所在文件。
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- 删除可能生成的未跟踪 `server` 二进制。
- `git diff --check`
