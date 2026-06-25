# 验证记录：拆出写作范式读侧文件

## 验证范围

本次为 Go package 内布局重构，重点验证：

- 读侧 helper 是否集中到 `paradigm_queries.go`。
- `paradigm.go` 主流程调用是否保持不变。
- 写作范式 lifecycle / publish / visible version 测试是否通过。
- API / agent 相关回归和 server 构建是否通过。

## 实际验证结果

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| 符号分布 | `rg -n "findVisibleParadigmTemplate\|paradigmTemplateVersions\|defaultParadigmVersion\|documentTemplateOwnedBy\|publishedParadigmVersion\|visibleParadigmTemplateVersions\|paradigmListVersion\|toParadigmListItem\|countBoundParadigmDocuments\|toParadigmVersionResponse" pkg/api/doccreation/paradigm.go pkg/api/doccreation/paradigm_queries.go pkg/api/doccreation/paradigm_service_test.go` | 通过，定义集中到 `paradigm_queries.go`，调用点仍在读路径 |
| 文件尺寸 | `wc -l pkg/api/doccreation/paradigm.go pkg/api/doccreation/paradigm_queries.go pkg/api/doccreation/distill.go pkg/api/doccreation/dto.go pkg/api/doccreation/dto_responses.go pkg/api/doccreation/web_search.go` | 通过，`paradigm.go` 从 507 行降到 351 行 |
| 包测试 | `go test -count=1 ./pkg/api/doccreation` | 通过 |
| API / agent 回归 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 通过 |
| server 构建 | `go build ./cmd/server` | 通过 |
| 构建产物清理与空白检查 | `rm -f server && git diff --check` | 通过 |

## 结果解读

`paradigm_service_test.go` 的手工写作范式生命周期、发布后草稿修改不影响公开写作范式、无版本发布失败等用例仍通过，说明 owner / public 可见性、默认版本、发布版本、绑定文档计数和响应组装行为保持。

## 未覆盖项

本次未跑前端验证，因为没有触碰前端、HTTP handler、请求响应结构或运行时交互。
