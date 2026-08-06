# 验证记录：拆出写作范式发布文件

## 验证范围

本次为 Go package 内布局重构，重点验证：

- 发布相关符号是否集中到 `paradigm_publish.go`。
- `PublishParadigm` / `UnpublishParadigm` 的调用路径是否保持。
- 发布后公开版本冻结与无版本发布失败测试是否通过。
- API / agent 相关回归和 server 构建是否通过。

## 实际验证结果

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| 符号分布 | `rg -n "PublishParadigm\|UnpublishParadigm\|documentTemplatePublishConfig\|PublishPointer\|UnpublishPointer\|ErrDocumentTemplatePublishMissing" pkg/api/doccreation/paradigm.go pkg/api/doccreation/paradigm_publish.go pkg/api/doccreation/paradigm_service_test.go pkg/api/doccreation/handler_paradigms.go` | 通过，发布入口和 publish config 集中到 `paradigm_publish.go` |
| 文件尺寸 | `wc -l pkg/api/doccreation/paradigm.go pkg/api/doccreation/paradigm_publish.go pkg/api/doccreation/paradigm_queries.go pkg/api/doccreation/dto.go pkg/api/doccreation/dto_responses.go pkg/api/doccreation/web_search.go` | 通过，`paradigm.go` 从 351 行降到 295 行 |
| 包测试 | `go test -count=1 ./pkg/api/doccreation` | 通过 |
| API / agent 回归 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 通过 |
| server 构建 | `go build ./cmd/server` | 通过 |
| 构建产物清理与空白检查 | `rm -f server && git diff --check` | 通过 |

## 结果解读

`paradigm_service_test.go` 中发布后草稿修改不改变公开写作范式、无版本发布失败等用例仍通过，说明 `assets.PublishPointer` 配置、默认版本冻结和错误映射保持。

## 未覆盖项

本次未跑前端验证，因为没有触碰前端、HTTP handler、请求响应结构或运行时交互。
