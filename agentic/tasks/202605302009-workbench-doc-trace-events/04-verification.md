# 04 验证

## 验证范围

本阶段验证完整 `agent_trace_events` execution graph 的最小闭环：数据库模型、AutoMigrate、proposal trace API、旧 `agent_steps` 兼容合成、前端类型与 Workbench Doc 展示。

## 已执行验证

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| Go 格式化 | `/usr/local/go/bin/gofmt -w internal/models/agent_trace_event.go pkg/api/doccreation/dto.go pkg/api/doccreation/handler.go pkg/api/doccreation/service.go pkg/api/doccreation/service_test.go cmd/server/main.go` | 通过 |
| 后端包级测试 | `/usr/local/go/bin/go test ./pkg/api/doccreation` | 通过：`ok github.com/quboliu/code-scalpel/backend/pkg/api/doccreation 0.056s` |
| 前端 TypeScript | `cd web/app && npm exec -- tsc --noEmit` | 通过 |

## 失败但已解释的验证

| 命令 | 结果 | 处理 |
| --- | --- | --- |
| `gofmt -w ...` | 失败：PATH 中没有 `gofmt` | 改用 `/usr/local/go/bin/gofmt` 成功完成 |
| `npm --prefix web/app run lint` | 失败：`next lint` 进入 ESLint 初始化交互 | 项目未配置 Next lint，改用非交互 `tsc --noEmit` 覆盖本阶段前端类型风险 |
| `npm --prefix web/app exec tsc -- --noEmit` | 失败：npm exec 参数分隔错误，只打印 `tsc` help | 改用 `cd web/app && npm exec -- tsc --noEmit` 成功完成 |

## 覆盖结论

- 新表 `agent_trace_events` 与 `agent_trace_edges` 已加入 AutoMigrate。
- `GET /doc-creation/proposals/:id/trace` 继续返回旧 `session` / `steps`，同时新增 `events` / `edges`。
- 对没有持久化 trace event 的历史 proposal，会从 proposal + agent steps 合成稳定 graph。
- 对已有持久化 trace event 的 proposal，优先返回持久化 graph，不重复合成。
- Workbench Doc 证据面板已显示 graph event/edge 数量与前 6 个 event。

## 剩余风险

- 当前只是 trace graph 的数据结构与 doc proposal trace view。真实 agent runtime 还没有在每次 tool call 时主动写入 `agent_trace_events`；后续 DLP、联网搜索、自动发现项目接入时必须写真实事件。
- 当前前端是 timeline/list 形态，不是可拖拽 DAG 画布；满足审计闭环，后续可以按 UX 需要升级。
