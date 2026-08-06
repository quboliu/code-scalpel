# 02 现状分析

## 当前实现位置

- `pkg/lexicon/normalizer.go`
  - `Normalize`：用固定 `DefaultBucketLimit=80` 按 scope/scope_ref 分桶，逐桶调用 `normalizeBucket`。
  - `normalizeBucket`：将候选 JSON 放入 prompt，调用 `provider.Complete`，未设置每桶输出预算。
  - `parseNormalizedTerms`：对原始响应做简单 trim 和 `json.Unmarshal`，失败统一报 `parse lexicon normalization response: ...`。
- `pkg/generation/provider.go`
  - `CompletionRequest` 只有 model/system/user/history，无 per-request `MaxTokens`。
- `pkg/generation/openai_compatible.go` 与 `pkg/generation/anthropic.go`
  - 非 chat `Complete` 使用客户端配置默认 max tokens，DeepSeek 配置默认值为 4000。

## 关键路径

```text
Engine.Build
  -> Extractor.Extract
  -> Normalizer.Normalize
     -> bucketCandidates(DefaultBucketLimit=80)
     -> normalizeBucket
        -> provider.Complete
        -> parseNormalizedTerms
```

## 一手症状对照

- 图候选与分桶正常：故障不在 extractor/Neo4j。
- DeepSeek 三次重试均 `unexpected end of JSON input`：符合完整 JSON 输出被 token 截断后裸 `json.Unmarshal` 的错误形态。
- 当前没有 finish reason 与响应摘要分类，因此无法判断是 max_tokens、空响应还是非 JSON 文本。

## 已知问题

1. 请求没有 per-bucket `MaxTokens`，固定默认值无法随候选数量增长。
2. 解析只做简单 `TrimPrefix/TrimSuffix`，不能处理模型常见前后缀文本，也不能稳定剥离围栏。
3. 空响应、非 JSON、截断都收敛成泛化 parse error。
4. 固定初始桶大小可能使单次 JSON 输出超过预算，失败后没有归一层拆桶恢复路径。

## 影响上下游

- 上游候选提取不需要变更。
- 下游 store 只接收成功解析的 `NormalizedTerm`，无需 schema 变更。
- provider 层新增可选字段会被所有编译调用点看见，但零值保持既有默认行为。
