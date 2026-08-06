# 需求分析

## 背景

当前仓库在 `golangci-lint v2.12.2` 下仍有多类静态检查问题，用户要求以根本修复方式把 lint issue 清零。

## 目标

- 执行 `~/go/bin/golangci-lint run --timeout=180s`，逐项确认现有 issue。
- 不修改 `.golangci.yml`、`.golangci.bck.yml`、`.github/`、`deployments/ci/`、`web/`。
- 不新增 `//nolint`，不通过屏蔽、禁用、排除规则绕过 lint。
- 修复 `errcheck`、`gocritic`、`govet`、`staticcheck`、`unused`、`ineffassign` 等问题到 0。
- 验证 `go build ./...`、`go vet ./...`、`go test ./pkg/... ./internal/...` 通过。
- 不做 git commit。

## 非目标

- 不重构无关业务逻辑。
- 不调整 lint 配置或 CI 配置。
- 不引入外部服务依赖。

## 用户故事

作为维护者，我希望当前 Go 代码在既有 lint 规则下全部通过，这样后续 CI 与本地开发能基于同一质量基线继续推进。

## 输入输出

- 输入：当前仓库代码、既有 `golangci-lint` 配置、用户指定的验证命令。
- 输出：根因修复后的 Go 代码、任务文档与验证记录。

## 影响范围

预计影响 Go 源码与测试文件，范围由 lint 实际报告决定。禁止路径不纳入改动范围。

## 约束

- 必须保护既有用户改动，不回退不相关修改。
- 错误处理优先真实处理；确实可忽略时用显式 `_ =`。
- 删除 unused 前需要确认全仓无引用。

## 风险

- 部分 errcheck 修复可能改变错误传播路径。
- 删除 unused 代码可能影响未来计划但当前无引用的接口。
- 当前 worktree 已有大量改动，需避免把无关改动纳入判断。

## 验收

- `~/go/bin/golangci-lint run --timeout=180s` 输出 0 issue。
- `go build ./...` 通过。
- `go vet ./...` 通过。
- `go test ./pkg/... ./internal/...` 通过。

