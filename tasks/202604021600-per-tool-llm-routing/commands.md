# 命令与工具记录

## 文档信息

- Task ID: 202604021600-per-tool-llm-routing
- 日期: 2026-04-02

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `go build ./...` | 编译检查 | 通过 |
| 2 | `go test ./pkg/agent/ -run TestProviderRegistry -v` | Registry 测试（含新增路由测试） | 14/14 PASS |
| 3 | `go test ./pkg/agent/ -v -count=1` | 全量 agent 包测试 | 全部 PASS |
| 4 | `npx tsc --noEmit --pretty` | 前端 TypeScript 类型检查 | 通过 |
