# 方案设计

## 候选方案

### 方案 A：保持现状

继续把输出归一化 helper 放在 `distill.go`。优点是零改动；缺点是主流程文件继续混入字符串清理和错误包装细节。

### 方案 B：拆出 distill output 文件

新增 `distill_output.go`，移动 LLM 输出归一化 helper。优点是职责清楚、风险低；缺点是仍属于文件布局优化，未处理自动选材和 prompt 构建的后续拆分。

### 方案 C：抽象 OutputNormalizer Interface

把输出归一化抽成 Interface / Adapter。当前只有一套内置处理规则，也没有替换需求；按“一个 adapter = hypothetical seam”原则，此方案会制造浅 Module。

## 最终方案

采用方案 B。

理由：

- helper 纯度高，移动风险低。
- 不改变任何 public Interface 或 Distillation 行为。
- 为后续继续拆 `distill.go` 的 auto-select / prompt build 做准备。

## 实施切片

1. 新增 `pkg/api/doccreation/distill_output.go`。
2. 从 `distill.go` 移动：
   - `normalizeLLMParadigm`
   - `tryNormalizeLLMParadigm`
   - `stripMarkdownFence`
   - `isMarkdownFenceStart`
   - `isFenceClose`
   - `emptyParadigmDoc`
   - `invalidParadigmOutputError`
3. 调整 imports：新文件需要 `fmt`、`strings`、`paradigm`；`distill.go` 仍保留主流程所需 imports。
4. 运行定位检查、gofmt、测试、构建和空白检查。

## 变更点

- 新增文件：`pkg/api/doccreation/distill_output.go`
- 修改文件：`pkg/api/doccreation/distill.go`

## 接口 / 数据结构变更

无。

## 兼容性

同 package helper 名称和签名保持不变。`summary.go` 对 `stripMarkdownFence` 的调用不受影响。

## 回滚方案

如果验证失败，将 helper 移回 `distill.go` 并删除 `distill_output.go`。

## 验证方案

- `rg -n "normalizeLLMParadigm|tryNormalizeLLMParadigm|stripMarkdownFence|isMarkdownFenceStart|isFenceClose|emptyParadigmDoc|invalidParadigmOutputError" pkg/api/doccreation`
- `gofmt -w pkg/api/doccreation/distill.go pkg/api/doccreation/distill_output.go`
- `wc -l pkg/api/doccreation/distill.go pkg/api/doccreation/distill_output.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`
