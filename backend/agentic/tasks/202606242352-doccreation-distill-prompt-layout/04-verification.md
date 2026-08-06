# 验证记录：拆出蒸馏 prompt 文件

## 验证范围

本次为 Go package 内布局重构，重点验证：

- prompt 相关符号是否集中到 `distill_prompts.go`。
- `distill.go` 主流程调用是否保持不变。
- 现有 Distillation 行为断言是否通过。
- API / agent 相关回归和 server 构建是否通过。

## 实际验证结果

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| 符号分布 | `rg -n "docParadigmDistillMaxSourceChars\|paradigmMarkdownSchema\|docParadigmDistillerPrompt\|docParadigmRefinerPrompt\|buildParadigmRefineUserPrompt\|resolveParadigmDistillerPrompt\|forceParadigmMarkdownContract\|buildParadigmDistillUserPrompt\|distillSourceBudgets\|attachmentValue" pkg/api/doccreation/distill.go pkg/api/doccreation/distill_prompts.go pkg/api/doccreation/distill_test.go` | 通过，定义集中到 `distill_prompts.go`，调用点和测试仍正常引用 |
| 文件尺寸 | `wc -l pkg/api/doccreation/distill.go pkg/api/doccreation/distill_prompts.go pkg/api/doccreation/distill_auto_select.go pkg/api/doccreation/distill_output.go` | 通过，`distill.go` 从 512 行降到 368 行 |
| 包测试 | `go test -count=1 ./pkg/api/doccreation` | 通过 |
| API / agent 回归 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 通过 |
| server 构建 | `go build ./cmd/server` | 通过 |
| 构建产物清理与空白检查 | `rm -f server && git diff --check` | 通过 |

## 结果解读

`distill_test.go` 中对 `docParadigmDistillerPrompt`、`docParadigmRefinerPrompt`、源文章 prompt 内容和精修 prompt 内容的断言仍通过，说明本次移动没有改变 prompt 文案或调用行为。

## 未覆盖项

本次未跑前端验证，因为没有触碰前端、HTTP 路由、请求响应结构或运行时交互。
