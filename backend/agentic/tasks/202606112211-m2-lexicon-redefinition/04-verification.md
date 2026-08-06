# 04 验证记录

## 文档信息

- Task ID: 202606112211-m2-lexicon-redefinition
- 需求标题: M2 术语册复现级概念词汇重定义
- 日期: 2026-06-11
- 负责人: Codex

## 1. 验证范围

- 后端编译与全量测试。
- 术语册聚焦测试：结构校验、缺字段拒收、同项目旧口径清理、prompt 重定义、导出 Reconstruction Prompt、API 返回新字段。
- 前端 TypeScript 与生产构建。
- 未跑 git，未跑 docker。

## 2. 实际执行

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| 后端聚焦测试 | `GOCACHE=/tmp/go-build-cache go test ./pkg/lexicon ./pkg/api/artifact` | 通过 |
| 后端全量构建 | `GOCACHE=/tmp/go-build-cache go build ./...` | 通过 |
| 后端全量测试 | `GOCACHE=/tmp/go-build-cache go test ./...` | 通过 |
| 前端依赖检查 | `test -d node_modules && echo node_modules-present || echo node_modules-missing` | `node_modules-present`，未执行 `npm ci` |
| 前端类型检查 | `npx tsc --noEmit` | 通过 |
| 前端生产构建 | `npm run build` | 通过；仅有既有 ESLint warnings |

## 3. 关键测试覆盖

- `TestNormalizerUsesProviderBucketResponse`：验证新 prompt 包含复现级概念词汇与禁止逐文件/逐函数说明，且解析 `category`、`usage`。
- `TestNormalizerRejectsTermsWithoutCategoryOrUsage`：验证缺 category 或 usage 时拒收。
- `TestNormalizerRejectsTermsWithoutCandidateEvidence`：验证 evidence 为空或不锚定仍被拒收。
- `TestStoreUpsertTermsReplacesProjectAnalysisVersion`：验证新版本写入后清掉同项目旧口径词条。
- `TestExportMarkdownAndCSV`：验证 markdown 有 `Reconstruction Prompt`，CSV 有 `category`、`usage`。
- `TestListLexiconFiltersAndReturnsExports`：验证 API 返回 `category`、`usage`。

## 4. 风险与残留

- 前端 build 输出多处既有 React Hook / a11y warning，本任务未引入新 lint error，也未处理既有 warning。
- 未做自动复现测试，符合用户决策。
- 未启动真实服务做页面冒烟；本任务要求的前端门禁为 TypeScript 与生产构建。

## 5. 验证结论

本任务的后端、前端和导出形态验证均已通过。证据锚定拒收、项目边界过滤和路径规范化没有被削弱。
