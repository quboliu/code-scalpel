# 03 方案设计

## 候选方案

| 方案 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- |
| 只剥离围栏 | 改动小 | 不能解决截断和大桶预算 | 不采用 |
| 固定提高全局 DeepSeek max tokens | live 可能缓解 | 依赖部署配置，不能按桶自适应 | 不采用 |
| normalizer 自适应预算 + 解析分类 + 拆桶重试 | 直击根因，候选不丢失，可测试 | 改动跨 normalizer/provider | 采用 |

## 最终方案

1. 在 `generation.CompletionRequest` 增加可选 `MaxTokens int`。
2. `OpenAICompatibleClient.Complete` 与 `AnthropicClient.Complete` 使用 `req.MaxTokens > 0` 覆盖客户端默认值。
3. normalizer 按候选数估算输出预算：
   - 基础预算覆盖 JSON 结构与定义字段。
   - 每候选增加固定 token 余量。
   - 预算有上下限，避免小桶过小、大桶无限膨胀。
4. 初始分桶使用 `safeBucketLimit`，将 `DefaultBucketLimit` 收紧到预算内。
5. `normalizeBucketWithSplit`：
   - 单桶正常调用。
   - 若解析错误分类为截断且候选数大于 1，则确定性二分为左右两半递归重试。
   - 不丢候选，不随机重排。
6. `parseNormalizedTerms`：
   - 空白响应直接报空响应。
   - 剥离 Markdown code fence。
   - 在文本中定位第一个完整 JSON 对象或数组，支持字符串内括号与转义。
   - 支持 `{ "terms": [...] }` 与 `[...]` 两种形态。
   - 对 EOF / unexpected end / 未闭合括号归类为截断；找不到 JSON 起点归类为非 JSON。

## 实施切片

1. 增加单测，先覆盖当前缺陷。
2. 扩展 `CompletionRequest.MaxTokens` 并接入 provider。
3. 改 normalizer 预算、解析、拆桶。
4. 跑 targeted test，再跑全量 build/test。
5. 写验证与交付报告，另存 `/tmp/m2-fix2-report.md`。

## 接口/数据结构变更

- `generation.CompletionRequest` 新增可选字段：

```go
MaxTokens int
```

零值保持兼容；正数表示本次 completion 的输出 token 上限建议。

## 兼容性

- 现有调用点不设置 `MaxTokens` 时仍使用 provider 默认配置。
- Lexicon normalizer 设置 `MaxTokens` 后只影响 lexicon 归一调用。

## 回滚方案

- 回滚 `CompletionRequest.MaxTokens` 字段和 provider 覆盖逻辑。
- 回滚 normalizer 拆桶和解析变更。
- 保留新增单测作为问题再现依据，或随回滚一起移除。

## 高风险观察点

- 观察 provider 返回的 `finish_reason=max_tokens` 是否仍出现。
- 观察 lexicon 归一 bucket count 是否因拆桶增加。
- 观察错误日志是否出现明确分类：截断、非 JSON、空响应。

## 验证方案

- `GOCACHE=/tmp/code-scalpel-go-cache go test ./pkg/lexicon -run 'TestNormalizer|TestParseNormalizedTerms' -count=1`
- `GOCACHE=/tmp/code-scalpel-go-cache go build ./...`
- `GOCACHE=/tmp/code-scalpel-go-cache go test ./...`
