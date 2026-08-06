# 01 需求分析

## 文档信息

- Task ID: 202606112112-m2-lexicon-normalizer-parse
- 需求标题: 修复 M2 lexicon 轨 live 归一响应解析失败
- 日期: 2026-06-11
- 负责人: Codex

## 1. 需求背景

dogfooding 第三轮 live 实跑中，lexicon 轨图候选与分桶已正常，Neo4j 已通，但 LLM 归一阶段 provider=deepseek 连续三次失败：

```text
parse lexicon normalization response: unexpected end of JSON input
```

症状指向归一响应解析阶段，可能由输出 token 截断、Markdown 围栏或前后缀文本、空响应/拒答未分类导致。

## 2. 目标与非目标

### 目标

- 让 lexicon normalizer 可解析带 Markdown 围栏、前后缀文本的 JSON 对象或数组。
- 按候选数估算 completion 输出预算并透传 `MaxTokens`。
- 单桶候选数受预算约束，失败疑似截断时在归一层确定性二分拆桶重试。
- 将解析失败分类为截断、非 JSON、空响应，错误包含响应长度与前 200 字符摘要。
- 增加单测覆盖围栏剥离、截断分类、超大桶拆分、空响应。

### 非目标

- 不改图候选提取、Neo4j 查询、持久化 schema。
- 不通过静默丢弃候选来缩短桶。
- 不跑 git、Docker 或 live 环境重放。

## 3. 用户故事

1. 作为 dogfooding 使用者，我希望 lexicon 归一不会因模型包裹 JSON 而失败，以便 live 产物轨能闭环。
2. 作为运维排障者，我希望解析错误能区分截断、非 JSON、空响应，以便快速判断是预算、模型输出格式还是 provider 异常。
3. 作为工程维护者，我希望超大桶自动拆分而不是丢候选，以便保持候选覆盖完整且结果可复现。

## 4. 输入与输出

- 输入：`[]Candidate` 候选桶、LLM 文本响应、provider finish reason / usage。
- 输出：`[]NormalizedTerm`；失败时输出分类明确的错误信息。
- 代码输出：normalizer 与 completion provider 的最小兼容扩展、单测。

## 5. 影响范围

- `pkg/lexicon/normalizer.go`
- `pkg/lexicon/engine_test.go`
- `pkg/generation/provider.go`
- `pkg/generation/openai_compatible.go`
- `pkg/generation/anthropic.go`

## 6. 约束条件

- 必须先取证再修。
- 禁止 `t.Skip`。
- 验证命令必须使用 `GOCACHE=/tmp/...`。
- 不运行 git/docker。
- 全量 `go build ./... && go test ./...` 必须执行；失败不得假装完成。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| completion request 新增字段影响 provider | 编译或默认行为回归 | 中 | 字段可选，provider 仅在正数时覆盖默认值 |
| 自动拆桶改变 bucket count | 统计值变化 | 中 | 仅在预算约束或截断失败时发生；不丢候选 |
| JSON 前后缀裁剪误截 | 解析错误 | 低 | 使用括号匹配并尊重字符串转义 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 围栏/前后缀解析 | 带说明文字与 ```json 围栏的响应可解析 | 1 |
| AC-2 | 截断分类 | 不完整 JSON 返回包含“截断”语义、长度和摘要的错误 | 2 |
| AC-3 | 空响应分类 | 空白响应返回明确“空响应”错误 | 2 |
| AC-4 | 超大桶拆分 | 单个大桶遇截断时自动二分重试且不丢候选 | 3 |
| AC-5 | 全量验证 | `go build ./...` 与 `go test ./...` 通过 | 1,2,3 |

## 9. 结论

进入现状分析与方案设计。当前无用户输入阻塞。
