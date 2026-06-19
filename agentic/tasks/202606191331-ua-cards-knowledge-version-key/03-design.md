# 03 方案设计

## 1. 候选方案

| 方案 | 描述 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A | 只改 `GetCardsUaKnowledgeGraph` | 改动最小 | insights snapshot 仍可能被 artifact 版本污染 | 不采用 |
| B | UA Knowledge + insights/drilldown 统一用 code_analysis version | 覆盖 UA Knowledge 依赖链，风险可控 | 尚未覆盖所有 graph API | 采用 |
| C | 全仓统一版本体系重构 | 最彻底 | 涉及 layout、catalog、artifact、worker，多模块风险大 | 后续 ADR 级任务 |

## 2. 最终方案

- 在 `Service` 增加 `latestGraphAnalysisVersion(ctx, projectID)`:
  - 复用 `latestCodeAnalysisVersion`。
  - 无成功 code_analysis 时返回 `none`，保持既有空版本语义。
- 替换以下调用:
  - `GetCardsUaKnowledgeGraph`
  - `GetProjectInsights`
  - `PrebuildProjectInsights`
  - `GetInsightDrilldown`
- 增加测试:
  - graph-derived version helper 忽略更晚 artifact/layout job。
  - `GetProjectInsights` 在 code_analysis 与 artifact 两个 snapshot 同时存在时选择 code_analysis snapshot。

## 3. 兼容性

- API schema 不变。
- 无 code_analysis 时仍使用 `none`，不会新增 204/500 行为。
- artifact/lexicon/profile latest run 读取逻辑不变。

## 4. 回滚方案

回滚本任务提交即可恢复旧 `buildProjectVersion` 行为。

## 5. 验证方案

- `go test ./pkg/api/graph -run 'GraphAnalysisVersion|ProjectInsightsUsesLatestCodeAnalysis|CardsUaKnowledge|KnowledgeGraph'`
- `go test ./pkg/api/graph`
