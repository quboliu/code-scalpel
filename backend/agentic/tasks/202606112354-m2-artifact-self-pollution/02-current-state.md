# 02 现状分析

## 文档信息

- Task ID: 202606112354-m2-artifact-self-pollution
- 需求标题: 修复 M2 产物管线自产物回流污染
- 日期: 2026-06-11
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: artifact worker 的四轨 handler 注册。
- 关键服务: lexicon extractor、readme artifact handler。
- 关键页面: 无。
- 配置位置: 无配置项参与。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `pkg/lexicon/extractor.go` | 从图谱与 README 类 Space 文档抽候选 | 是 |
| `pkg/lexicon/engine_test.go` | lexicon 单元测试夹具 | 是 |
| `pkg/artifact/handlers.go` | readme 轨 prompt 生成与发布 | 是 |
| `pkg/artifact/types.go` | artifact handler 接口类型 | 是 |
| `pkg/artifact/orchestrator_test.go` | artifact handler 单元测试 | 是 |
| `cmd/worker/main.go` | 生产 handler 依赖注入 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
artifact worker
  -> buildArtifactHandlers
  -> LexiconHandler / ReadmeHandler
  -> lexicon Extractor 从图谱与 Space README 抽候选
  -> readme handler 生成 artifacts/<version>/readme/project-readme.md
```

### 2.2 关键调用说明

- lexicon extractor 先取图谱候选，再在 DB 存在时扫描 Space 中路径或名称包含 `readme` 的文件。
- readme handler 只加载项目名称、描述、语言、来源与 analysis version，然后直接请求 LLM 生成项目导读。
- worker 中 `artifactProjectLoader` 当前只实现项目元信息加载，不提供真实文件结构。

## 3. 当前实现机制

### 3.1 功能行为

- `extractReadmeTerms` 的 SQL 只限制 `project_id`、软删除状态、README 名称匹配。
- readme 轨发布路径固定为 `artifacts/<analysis_version>/readme/project-readme.md`。
- 产物发布通过 Space service 写回 `project_space_items`，其 `source_kind` 会是 generated。

### 3.2 关键逻辑

- README token 通过正则抽取，再经过 proper noun 与 term 校验，最后作为 `readme_term` 项目级候选。
- readme prompt 没有结构白名单，也没有禁止引用不存在路径的硬约束。

### 3.3 已有保护/约束

- 模块级/符号词条来自图谱候选，有标准库过滤和路径归一化。
- Space item 模型有 `source_kind`、`profile_role`、`path` 字段，可用于区分人工/上传源和生成源。

## 4. 已知问题

- `artifacts/<version>/readme/project-readme.md` 满足 README 名称匹配，会被下一轮 lexicon 当做人写真源。
- AI 生成 readme 中的幻觉路径进入 `readme_term` 候选后，会污染项目级概念。
- readme 轨自身缺少真实目录树输入，不能从 prompt 层阻断路径幻觉。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- lexicon extractor 的 README 候选扫描。
- artifact readme handler 的 prompt 构造。
- worker artifact handler 的依赖注入。

### 5.2 相关接口

- 包内 `ProjectInfoLoader` 和将新增的可选结构加载接口。

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- `project_space_items.path`
- `project_space_items.source_kind`
- `project_space_items.profile_role`
- `project_space_items.item_type`
- `project_space_revisions.content_text`

## 6. 上下游影响

### 6.1 上游依赖

- Space README 文档、项目元信息与 Neo4j 图谱 package list。
- LLM provider 可用性。

### 6.2 下游影响

- lexicon 项目级概念的 README evidence 更可信。
- readme artifact 输出更受真实结构约束。
- 既有 lexicon symbol export 不应受影响。

## 7. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: README 候选源未隔离自产物；readme prompt 未接地。
- 后续设计重点: 源头过滤、结构注入、单元回归与全量 Go 验证。
