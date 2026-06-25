# 验证记录：Web / Discovery handler 文件拆分

## 验证范围

本轮验证覆盖 `pkg/api/doccreation` 中 Web search、Project discovery、Web snapshot handler 的文件归属迁移，以及相关 API / agent 包编译测试。由于本切片只移动同包内 handler 方法，没有改路由注册、HTTP 状态码、JSON contract、service Implementation 或业务流程，因此不需要数据库迁移或前端冒烟。

## 实际执行

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| 格式化 | `gofmt -w pkg/api/doccreation/handler_plans.go pkg/api/doccreation/handler_web.go` | 通过 |
| 符号分布 | `rg -n "RunPlanWebSearch|DiscoverPlanProjects|GetWebSnapshot" pkg/api/doccreation/handler*.go pkg/api/doccreation/web_search.go pkg/api/doccreation/project_discovery.go` | 通过，handler 定义集中到 `handler_web.go`，route 注册仍引用同名方法 |
| 单包测试 | `go test -count=1 ./pkg/api/doccreation` | 通过 |
| 相关包测试 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 通过 |
| 构建 | `go build ./cmd/server` | 通过 |
| Diff 检查 | `rm -f server && git diff --check` | 通过 |

## 结论

Web / Discovery handler 已从 Plan handler 文件迁移到独立 Module，所有 HTTP Interface 和 service 调用保持不变。验证未发现行为回归。
