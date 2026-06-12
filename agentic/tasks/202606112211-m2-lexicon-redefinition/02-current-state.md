# 02 现状分析

## 文档信息

- Task ID: 202606112211-m2-lexicon-redefinition
- 需求标题: M2 术语册复现级概念词汇重定义
- 日期: 2026-06-11
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: artifact lexicon 轨调用 `LexiconHandler.Handle`，再调用 `Engine.Build`。
- 关键服务: `pkg/lexicon` 的 `Extractor`、`Normalizer`、`Store`、`ExportMarkdown`、`ExportCSV`。
- 关键页面: `web/app/src/app/(dashboard)/codesets/[id]/lexicon/page.tsx`。
- 配置位置: 无新增配置；数据库 schema 通过主服务 AutoMigrate 包含 `models.LexiconTerm`。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `docs/adr/0020-artifact-pipeline-and-lexicon.md` | ADR 依据 | 否 |
| `internal/models/lexicon_term.go` | `lexicon_terms` GORM 模型 | 是 |
| `pkg/lexicon/types.go` | Candidate / NormalizedTerm 类型 | 是 |
| `pkg/lexicon/normalizer.go` | LLM 调用、解析、质量拒收、桶策略 | 是 |
| `pkg/lexicon/prompts/normalize_terms.md` | 蒸馏 prompt | 是 |
| `pkg/lexicon/store.go` | 写入与列表查询 | 是 |
| `pkg/lexicon/export.go` | markdown/csv 导出 | 是 |
| `pkg/api/artifact/dto.go`、`service.go` | API DTO 与查询 | 是 |
| `web/app/src/lib/api.ts`、术语册页面 | 前端类型与展示 | 是 |
| `pkg/lexicon/*_test.go`、`pkg/api/artifact/*_test.go` | 单测 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
artifact.lexicon job
  -> LexiconHandler.Handle
  -> Engine.Build
  -> Extractor.Extract
  -> Normalizer.Normalize
  -> Store.UpsertTerms
  -> Store.ListAllTerms
  -> ExportMarkdown / ExportCSV
  -> Space 发布 + artifact_runs 登记
```

### 2.2 关键调用说明

- `Extractor` 合并图谱候选和 README 候选，执行项目边界过滤、路径规范化和候选去重。
- `Normalizer` 按 `scope + scope_ref` 分桶，调用 LLM，将输出解析为 `NormalizedTerm`。
- `Normalizer` 已有 evidence 锚定索引，空 evidence 或无法匹配候选 evidence 的词条会被丢弃。
- `Store.UpsertTerms` 目前按 `(project_id, scope, scope_ref, term)` 冲突更新，保留 `first_seen_version`。
- `ExportMarkdown` 目前只输出术语表格，`ExportCSV` 只输出 `term/definition/aliases/domain/scope/scope_ref/evidence`。

## 3. 当前实现机制

### 3.1 功能行为

- Prompt 要求「把代码图谱候选词归一为面向工程团队的术语册条目」。
- definition 表达「该术语在本项目中的含义」，没有领域通用义与本项目体现的分离。
- term 必须来自候选或候选清晰别名，限制了抽象模式词汇生成。

### 3.2 关键逻辑

- `bucketCandidates` 已经以 scope 为 key 分组，并按 frequency 与 term 排序，满足确定性拆桶基础。
- `estimateNormalizationMaxTokens` 控制 MaxTokens 预算。
- `parseNormalizedTerms` 支持从 fenced text 抽取 JSON，并区分空响应、非 JSON、截断 JSON。

### 3.3 已有保护/约束

- 项目边界过滤: `normalizeCandidateForBoundary` 与 root module 推断。
- 路径规范化: `normalizeProjectPath` 去掉 `/source/` 前缀、位置后缀和非项目相对路径。
- evidence 锚定拒收: `candidateEvidenceIndex.matchesAny`。

## 4. 已知问题

- 缺 `category` 与 `usage`，无法表达复现级词汇结构。
- Prompt 未明确区分 project/module/file scope 的蒸馏关注点。
- Prompt 仍要求 term 来自候选或清晰别名，不利于输出「SKIP LOCKED 任务队列」这类由证据抽象出的专业词汇。
- Store 没有按 `(project_id, analysis_version)` 替换写入，旧 dogfood 口径可能残留在新导出/API 结果中。
- API 与前端没有 category/usage 字段。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- 术语册引擎与 artifact lexicon 轨。
- 前端术语册页面。

### 5.2 相关接口

- `GET /projects/:id/lexicon`
- Space `lexicon.md` / `lexicon.csv`

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- `lexicon_terms` 当前字段包括 `definition`、`aliases`、`domain`、`evidence`、`candidate_count`、版本字段。
- 主服务 AutoMigrate 已包含 `models.LexiconTerm`。

## 6. 上下游影响

### 6.1 上游依赖

- 图谱候选和 README 证据必须继续提供可锚定 evidence。
- LLM provider 继续返回 JSON。

### 6.2 下游影响

- API 下游会看到新增字段。
- CSV 消费者需要适配新增列。
- 前端表格需要新增展示列。

## 7. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: 词条结构、prompt 目标、导出形态、同版本替换写入。
- 后续设计重点: 在不削弱证据拒收的前提下，把 LLM 输出从符号注释改为复现级概念蒸馏。
