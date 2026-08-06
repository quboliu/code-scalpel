# 05 交付总结

## 需求分析摘要

用户报告的 live 症状是 provider=deepseek 的 lexicon 归一阶段连续三次失败：

```text
parse lexicon normalization response: unexpected end of JSON input
```

图候选、分桶、Neo4j 均已正常，因此任务目标聚焦在 `pkg/lexicon/normalizer.go` 的响应预算、解析健壮性、错误诊断和截断恢复。

## 现状分析摘要

原实现存在三处直接缺陷：

1. `generation.CompletionRequest` 无 `MaxTokens`，lexicon 调用无法按候选数提高输出预算，DeepSeek 默认 `4000` 容易截断长 JSON。
2. `parseNormalizedTerms` 只对响应做简单 trim 和裸 `json.Unmarshal`，无法稳定处理前后缀文本，也无法把 EOF 与空响应/非 JSON 区分。
3. 固定桶失败后没有归一层拆桶重试，只能把截断错误直接冒泡。

## 设计方案摘要

采用“自适应预算 + 稳健 JSON 提取 + 分类诊断 + 截断二分重试”：

- `CompletionRequest` 增加可选 `MaxTokens`，provider 零值保持原默认。
- normalizer 按候选数估算输出 token，并将默认桶上限收紧到预算可承载范围内。
- 响应解析定位第一个可解析 JSON 对象/数组，支持 `{terms:[...]}` 与 `[...]`。
- 解析失败分为空响应、非 JSON、截断 JSON，错误带 `response_len` 与 `response_head`。
- 截断类错误且桶内候选数大于 1 时，确定性二分重试，不丢候选。

## 实施内容

- `pkg/lexicon/normalizer.go`
  - 增加输出预算常量、`estimateNormalizationMaxTokens`、`safeBucketLimit`。
  - `Normalize` 使用预算内桶大小，并统计实际处理桶数。
  - 新增 `normalizeBucketWithSplit`，截断时二分递归。
  - `normalizeBucket` 传入 `MaxTokens`。
  - 重写解析逻辑，支持围栏/前后缀 JSON 提取与三类错误诊断。
- `pkg/generation/provider.go`
  - `CompletionRequest` 新增 `MaxTokens int`。
- `pkg/generation/openai_compatible.go`、`pkg/generation/anthropic.go`
  - `Complete` 支持 per-request `MaxTokens` 覆盖 provider 默认。
- `pkg/lexicon/engine_test.go`
  - 增加围栏/前后缀、截断、空响应、非 JSON、截断二分拆桶测试。
  - fake provider 记录请求，断言拆桶请求均设置 `MaxTokens`。

## 验证结果

已通过：

```bash
GOCACHE=/tmp/code-scalpel-go-cache go test ./pkg/lexicon -run 'TestNormalizer|TestParseNormalizedTerms' -count=1
GOCACHE=/tmp/code-scalpel-go-cache go build ./...
GOCACHE=/tmp/code-scalpel-go-cache go test ./...
```

未运行 git。未运行 Docker。未执行 live 重跑。

## 闭环结论

代码侧已闭环用户要求的四项修复与单测覆盖。原始 EOF 症状现在会被归类为截断 JSON，并触发归一层确定性二分拆桶；若最终仍失败，错误会带响应长度与前 200 字符摘要，便于判断是 provider 截断、非 JSON 还是空响应。
