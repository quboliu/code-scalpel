# 方案设计

## 候选方案

### 方案 A：修改 lint 配置

通过禁用规则或排除路径快速清零。该方案违反用户硬性要求，排除。

### 方案 B：逐类根因修复

以 lint 输出为清单，按 issue 类型逐个修复代码，保持行为等价并补足错误处理。该方案符合要求。

## 最终方案

采用方案 B。先跑 lint 获取完整清单，按文件分批处理：

1. 修复低风险机械问题：`ineffassign`、`staticcheck S1017/SA9003/ST1005`、`gocritic appendCombine/sprintfQuotedString/rangeValCopy`。
2. 修复控制流问题：`exitAfterDefer`、`evalOrder`、`govet nilness/unusedwrite`、`SA5011`。
3. 修复 `errcheck`：能返回则返回，测试中可用断言或 `require.NoError`，确实忽略时显式 `_ =`。
4. 修复 `unused`：用 `rg` 确认无引用后删除。
5. 重跑 lint，循环直到 0 issue。
6. 跑 build、vet、指定测试命令。

## 实施切片

- 切片 1：收集 lint 输出并分类。
- 切片 2：按文件修复静态问题。
- 切片 3：补齐错误处理与删除死代码。
- 切片 4：验证并补充文档。

## 变更点

变更点由 lint 实际输出决定，预计集中在 Go 源码与测试代码。

## 接口与数据结构

不计划新增公共接口或数据结构。若删除 unused 标识符，会先确认无引用。

## 兼容性

保持现有行为语义。错误处理新增返回或记录时，应维持调用方可预期行为。

## 回滚方案

本任务不提交 commit。若需回滚，可按文件审阅后撤销本任务新增改动，注意不要回退任务开始前已有的用户改动。

## 验证方案

- `~/go/bin/golangci-lint run --timeout=180s`
- `go build ./...`
- `go vet ./...`
- `go test ./pkg/... ./internal/...`

