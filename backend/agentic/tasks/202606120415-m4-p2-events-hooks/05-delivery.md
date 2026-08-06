# 交付总结：M4 P2 事件总线、脚本资产与 Hook

已按 ADR 0022 P2 完成最小闭环：新增事件总线、scripts 白名单动作资产、hooks 分发器、`hook.execute` processor、CRUD API 与四类事件发布点；保留既有直连触发链不变。验证已执行 `go build ./...` 与 `go test ./...`，均通过；未启动 docker / git。限制：`jobs.project_id` 仍为外键非空，因此 Hook 分发只会对 payload 含有效 `project_id` 的事件入队，通用 `asset.published` 事件会持久化但缺项目时不会生成 hook job，需后续类型化 asset publish payload 补齐。
