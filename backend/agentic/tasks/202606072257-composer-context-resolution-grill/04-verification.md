# 04 验证说明

## 执行命令

1. `gofmt -w pkg/composerctx/types.go pkg/composerctx/resolver.go pkg/composerctx/resolver_test.go`
   - 结果：成功。
2. `go test ./pkg/composerctx`
   - 结果：成功，新增 Module Interface 测试全部通过。
3. `go test ./pkg/agent`
   - 结果：成功，旧 Cody / code-agent resolver 测试继续通过。
4. `git diff --check`
   - 结果：成功，无空白格式错误。

## 验证覆盖

- 结构化 Result：覆盖 inline blocks、codeset handle、Plan field effects、command prompt、dropped references 与 budget metadata。
- 可见性：覆盖 owner-scoped 资源、builtin DiagramSet、system writing paradigm，以及其他用户私有资源丢弃。
- 版本语义：覆盖 writing paradigm version id，以及 writing/diagram template id 兼容输入返回实际 version id。
- 预算语义：覆盖单项截断、总额触顶和后续 inline block 省略。
- 兼容性：本切片未迁移 surface 调用，旧 `pkg/agent` 测试继续通过。

## 未执行项

- 未执行全仓 `go test ./...`。本切片新增独立 Module，且未接入运行时调用链；当前按方案执行新增 Module 测试与旧 `pkg/agent` 回归测试。
