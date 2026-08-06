# 方案设计

## 候选方案

### 方案 A：保持两份 implementation

继续让 `CreateDocument` 和 `createDocumentInTx` 各自创建 Document / Revision。优点是零改动；缺点是后续字段调整必须改两处，locality 差。

### 方案 B：让 `CreateDocument` 复用 `createDocumentInTx`

`CreateDocument` 只负责开启事务、调用 `createDocumentInTx`、事务成功后触发 `maybeRefreshDocumentSummary` 并返回。优点是创建 implementation 唯一，风险低；缺点是 `CreateDocument` 的逻辑更依赖 helper 返回指针正确性，需要测试锁住。

### 方案 C：抽象 Document creator Interface

将创建逻辑抽成 Interface / Adapter。当前只有一个 gorm implementation，也没有替换需求；按“一个 adapter = hypothetical seam”原则，此方案会制造浅 Module。

## 最终方案

采用方案 B，并新增 `CreateDocument` 公开入口测试。

理由：

- 消除重复 implementation。
- 不改变公开 Interface。
- 保持 `createDocumentInTx` 给 Plan generation 复用。
- 通过窄测试锁住关键行为。

## 实施切片

1. 新增 `service_documents_test.go`，覆盖 `CreateDocument` 创建 default title、initial Revision、`current_revision_id` 和 Bucket collection。
2. 修改 `CreateDocument`，在事务内调用 `createDocumentInTx`。
3. 保持 `maybeRefreshDocumentSummary` 在事务成功后调用。
4. 运行 gofmt、定位检查、测试、构建和空白检查。

## 变更点

- 修改文件：`pkg/api/doccreation/documents.go`
- 新增文件：`pkg/api/doccreation/service_documents_test.go`

## 接口 / 数据结构变更

无。

## 兼容性

`CreateDocument` 签名和返回行为保持不变。`createDocumentInTx` 签名保持不变。Plan generation 不受影响。

## 回滚方案

如验证失败，将 `CreateDocument` 的原 implementation 放回，并保留或调整测试以反映当前行为。

## 验证方案

- `rg -n "func \\(s \\*Service\\) CreateDocument|func \\(s \\*Service\\) createDocumentInTx|TestCreateDocumentCreatesInitialRevision" pkg/api/doccreation`
- `gofmt -w pkg/api/doccreation/documents.go pkg/api/doccreation/service_documents_test.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`
