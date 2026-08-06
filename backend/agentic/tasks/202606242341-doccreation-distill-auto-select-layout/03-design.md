# 方案设计

## 候选方案

### 方案 A：保持现状

继续把 auto-select flow 放在 `distill.go`。优点是零改动；缺点是主流程文件继续混合选材细节。

### 方案 B：拆出 auto-select 文件

新增 `distill_auto_select.go`，移动 auto-select prompt、类型、flow 和 helper。优点是 locality 明确、风险低；缺点是还没有拆 prompt build 和 template write helper。

### 方案 C：抽象 AutoSelect Interface

为选材新增 Interface / Adapter。当前只有一个 LLM auto-select implementation，也没有替换需求；按“一个 adapter = hypothetical seam”原则，此方案会制造浅 Module。

## 最终方案

采用方案 B。

理由：

- auto-select flow 边界清楚。
- 不改变 `ParadigmTurn` Interface。
- 与现有测试覆盖对齐。
- 为后续继续拆 `distill.go` 的 prompt 构建和模板写入 helper 做准备。

## 实施切片

1. 新增 `pkg/api/doccreation/distill_auto_select.go`。
2. 从 `distill.go` 移动 auto-select 常量、类型和 helper。
3. 调整 imports：新文件需要 `context`、`encoding/json`、`errors`、`fmt`、`log`、`strings`、`uuid`、`models`；`distill.go` 移除不再使用的 `log`。
4. 运行定位检查、gofmt、测试、构建和空白检查。

## 变更点

- 新增文件：`pkg/api/doccreation/distill_auto_select.go`
- 修改文件：`pkg/api/doccreation/distill.go`

## 接口 / 数据结构变更

无。

## 兼容性

同 package helper 名称和签名保持不变。`summary.go` 对 `documentCatalogueSummary` 的调用不受影响。

## 回滚方案

如果验证失败，将 auto-select helper 移回 `distill.go` 并删除 `distill_auto_select.go`。

## 验证方案

- `rg -n "docParadigmAutoSelect|autoSelectParadigmTurn|noParadigmSourceResponse|buildParadigmAutoSelectUserPrompt|documentCatalogueSummary|parseParadigmAutoSelectOutput|filterAutoSelectedDocuments|listParadigmAutoSelectDocuments" pkg/api/doccreation`
- `gofmt -w pkg/api/doccreation/distill.go pkg/api/doccreation/distill_auto_select.go`
- `wc -l pkg/api/doccreation/distill.go pkg/api/doccreation/distill_auto_select.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`
