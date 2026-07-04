# 验证记录

## 已执行

- `go test ./pkg/lexicon`：通过。
- `go test ./pkg/lexicon ./pkg/artifact`：通过。
- `go test ./...`：通过。

## 待执行

- 重新构建并部署后端服务。
- 清空数据后重新跑 146 个 seed 仓库，观察 `code_analysis`、`artifact.lexicon`、`artifact.profile`、`artifact.diagram`、`artifact.enrich` 全部轨道。
- 若仍失败，按失败根因继续修复并追加本文件。
