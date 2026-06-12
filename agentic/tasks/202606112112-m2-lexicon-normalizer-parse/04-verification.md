# 04 验证

## 验证环境

- 工作目录：`/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel-m2`
- Go cache：`GOCACHE=/tmp/code-scalpel-go-cache`
- 未运行 git。
- 未运行 Docker。

## 红灯证据

先增加回归测试后执行：

```bash
GOCACHE=/tmp/code-scalpel-go-cache go test ./pkg/lexicon -run 'TestNormalizer|TestParseNormalizedTerms' -count=1
```

初次失败：

```text
pkg/lexicon/engine_test.go:321:10: req.MaxTokens undefined (type generation.CompletionRequest has no field or method MaxTokens)
FAIL github.com/quboliu/code-scalpel/backend/pkg/lexicon [build failed]
```

该失败证明当前 completion 请求不能按桶传输出预算。

实现 JSON 候选扫描后，第二次 targeted test 暴露边界：

```text
expected truncated diagnostic with length and head, got parse lexicon normalization response: 非 JSON ...
```

根因是截断外层对象里的内部 `{...}` 可被扫描成完整片段，已通过保留外层未闭合信号修正。

## 通过结果

### Targeted regression

```bash
gofmt -w pkg/lexicon/normalizer.go pkg/lexicon/engine_test.go &&
GOCACHE=/tmp/code-scalpel-go-cache go test ./pkg/lexicon -run 'TestNormalizer|TestParseNormalizedTerms' -count=1 &&
GOCACHE=/tmp/code-scalpel-go-cache go build ./... &&
GOCACHE=/tmp/code-scalpel-go-cache go test ./...
```

结果：

```text
ok github.com/quboliu/code-scalpel/backend/pkg/lexicon 0.016s
```

### 全量 build

结果：`go build ./...` 通过，无输出。

### 全量 test

结果：`go test ./...` 通过；关键包包含：

```text
ok github.com/quboliu/code-scalpel/backend/pkg/lexicon 0.014s
ok github.com/quboliu/code-scalpel/backend/tests/e2e (cached)
ok github.com/quboliu/code-scalpel/backend/tests/integration (cached)
```

## 覆盖项

- Markdown 围栏 + 前后缀文本解析：已覆盖。
- 截断 JSON 归类为“截断 JSON”，带 `response_len` 与 `response_head`：已覆盖。
- 空响应归类为“空响应”：已覆盖。
- 非 JSON 响应归类为“非 JSON”：已覆盖。
- 截断后确定性二分拆桶且不丢候选：已覆盖，测试断言 4 个候选全部返回、provider 调用 3 次。
- 每次 lexicon normalizer completion 请求设置 `MaxTokens`：已覆盖，测试断言所有请求 `MaxTokens > 0`。

## 结论

验证通过。未执行 live 重跑、git、Docker。
