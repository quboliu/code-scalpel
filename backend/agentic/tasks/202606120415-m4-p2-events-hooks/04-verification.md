# 验证记录：M4 P2 事件总线、脚本资产与 Hook

## 构建

- 已执行：`GOCACHE=/tmp/codescalpel-gocache go build ./...`
- 结果：通过。

## 单测

- 已执行定向测试：`GOCACHE=/tmp/codescalpel-gocache go test ./pkg/events ./pkg/scripts ./pkg/hooks ./pkg/assets ./pkg/artifact ./pkg/worker ./pkg/routine ./pkg/api/scriptasset ./pkg/api/hookapi`
- 结果：第一次失败，因为新增测试误用了未在 `go.sum` 中存在的 `gorm.io/driver/sqlite`；已改回仓库既有 `github.com/glebarez/sqlite` 并通过。
- 已执行全量测试：`GOCACHE=/tmp/codescalpel-gocache go test ./...`
- 结果：通过。

## 症状级验证

本趟任务不启动 docker / live 栈，无法做真实端到端事件到 Hook 的数据库症状级验证。以单元测试模拟并发消费、重放、Hook 限速和动作执行作为最小验证闭环；报告中会明确该限制。

## 实际结果

- `pkg/events`：并发消费模拟不重复、游标重放通过。
- `pkg/scripts`：未知动作 fail-closed 拒收、动作执行 mock 顺序通过。
- `pkg/hooks`：filter 匹配、单 owner 频率限速、`hook.execute` job 入队通过。
- 新增测试路径检查无 `t.Skip`。
