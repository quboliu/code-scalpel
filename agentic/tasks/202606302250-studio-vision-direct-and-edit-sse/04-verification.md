# 验证记录

## 验证环境

- 仓库: `code-scalpel`
- 分支: `feat/studio-nodes`
- Go build cache: 使用 `GOCACHE=/tmp/go-build-cache`，因为默认 `/home/quboliu/.cache/go-build` 在当前沙箱内只读。
- 限制: 当前沙箱禁止本地监听端口，`httptest.NewServer` 会因 `socket: operation not permitted` 失败。

## 已执行验证

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| Go 格式化 | `gofmt -w ...` | 通过 |
| 定向测试 | `GOCACHE=/tmp/go-build-cache go test -count=1 ./pkg/api ./pkg/agent/... ./pkg/api/drawchat/... ./pkg/api/studio/... ./pkg/generation/...` | 通过 |
| 全量测试 | `GOCACHE=/tmp/go-build-cache go test -count=1 ./...` | 未完全通过；唯一失败为 `pkg/api/project.TestGitHubSourceImporterImportsDefaultBranchZipball` 的 `httptest.NewServer` 监听端口被沙箱禁止 |
| 排除环境阻塞包后的全量测试 | `export GOCACHE=/tmp/go-build-cache; go test -count=1 $(go list ./... \| grep -v '/pkg/api/project$')` | 通过；命令仍打印 Go module stat cache 只读 warning，但退出码为 0 |
| 全仓库构建 | `GOCACHE=/tmp/go-build-cache go build ./...` | 通过；退出码 0，打印 Go module stat cache 只读 warning |
| Diff 空白检查 | `git diff --check` | 通过 |

## 关键测试覆盖

- `pkg/api/drawchat/vision_test.go`
  - `vision_aux` 路径继续调用辅助视觉 provider，把“图像观察”转述 prepend 到 query，且主循环 `Images` 为空。
  - `generation` 路径不调用辅助视觉 provider，`DrawChatParams.Images` 非空，query 不含“图像观察”转述；结构化批注 grounding 仍保留 cell id、label 与用户批注。
  - unavailable 路径保持图片忽略，query 与无图基线一致。
- `pkg/api/agent_llm_adapter_test.go`
  - agent image block 会转成 provider 层 `generation.ChatMessage.Images`，证明图片不会在主循环到 LLM adapter 之间丢失。
- `pkg/api/studio/edit_handler_test.go`
  - `POST /studio/edit` 返回 `text/event-stream`。
  - SSE 事件序列为 `agent.thought -> source.delta -> source.delta -> source.final -> done`。
  - `source.delta` 累积结果等于 `source.final.source` 与 `source.final.edited_source`。
  - vision capability 为真且请求带图时，图片会传给 edit provider。

## 未完全满足项说明

用户要求 `go test ./...` 全绿。当前代码层面未发现失败；全量测试的唯一失败来自沙箱禁止 `httptest.NewServer` 本地监听端口：

```text
pkg/api/project.TestGitHubSourceImporterImportsDefaultBranchZipball
panic: httptest: failed to listen on a port: listen tcp6 [::1]:0: socket: operation not permitted
```

在同一环境中排除该需要监听端口的包后，其余全部包测试通过。若在允许本地 loopback listen 的开发机或 CI 上运行，应重新执行完整 `GOCACHE=/tmp/go-build-cache go test -count=1 ./...`。

