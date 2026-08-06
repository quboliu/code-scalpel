# 02 现状分析

## 文档信息

- Task ID: 202606120035-m2-lexicon-project-distillation
- 需求标题: 术语引擎项目级自底向上蒸馏主修
- 日期: 2026-06-12
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `pkg/lexicon/engine.go` 的 `Engine.Build`
- 关键服务: `Extractor`、`Normalizer`、`Neo4jGraphReader`、`Store`
- 关键页面: 无
- 配置位置: 无

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `pkg/lexicon/types.go` | 候选、词条、GraphReader 契约 | 是 |
| `pkg/lexicon/engine.go` | 术语构建顺序编排 | 是 |
| `pkg/lexicon/extractor.go` | 图谱候选与 README 候选抽取 | 是 |
| `pkg/lexicon/normalizer.go` | bucket、prompt 调用、输出校验 | 是 |
| `pkg/lexicon/neo4j.go` | Neo4j 图谱读取 | 是 |
| `pkg/lexicon/prompts/normalize_terms.md` | LLM 归一指令 | 是 |
| `pkg/lexicon/engine_test.go` | 单元测试 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
Engine.Build
  -> Extractor.Extract
  -> graph.ListSymbolCandidates + source_readme/space_doc 候选合并
  -> Normalizer.Normalize 按 scope/scope_ref 分桶调用 LLM
  -> Store.UpsertConceptTerms
  -> Extractor.ExtractSymbols
  -> SymbolAnnotator.Annotate
  -> Store.UpsertSymbolTerms
```

### 2.2 关键调用说明

- `Extractor.Extract` 会把图谱符号候选、source_readme 候选、space_doc 候选合并成同一个候选集合。
- `Normalizer.Normalize` 只按候选的 `scope/scope_ref` 分桶，没有表达“模块先、项目后”的阶段语义。
- `candidateEvidenceIndex.matchesAny` 支持 node_id、file、anchor 任一匹配；项目级 README 锚点可通过 anchor 匹配。

## 3. 当前实现机制

### 3.1 功能行为

- 图谱符号候选来自 Neo4j `Entity` 中 Package/Module/File/Function/Method/Class/Struct/Interface 等标签。
- README 候选通过 token 正则从源 README 或 Space README 中抽取，并标记为 `source_readme` 或 `space_doc`。
- LLM 输出必须包含 category、usage、evidence，否则会被丢弃。

### 3.2 关键逻辑

- `bucketCandidates` 以 scope/scope_ref 分组，按 key 排序后顺序处理。
- `normalizeDomain` 会把 readme domain 修正为候选的 domain hint 或 project。
- 模块 scope_ref 会根据 evidence file 目录重写。

### 3.3 已有保护/约束

- 非空图谱但候选为零时 fail-closed。
- 无 evidence、无 category、无 usage、无法匹配候选 evidence 的词条会被拒收。
- 符号册与概念册通过 `entry_kind` 分开存储。

## 4. 已知问题

- 项目级概念没有专用的包级拓扑摘要输入。
- 项目级概念没有显式消费模块级概念集合。
- README/Space 文档候选会作为项目级候选混入主输入。
- normalizer prompt 的 JSON schema 仍写 `graph|readme`，没有表达 `source_readme` 是补充背景。
- 项目级 evidence 没有限制在包/模块锚点，可能以文档候选作为主要支撑。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- `pkg/lexicon`。

### 5.2 相关接口

- 内部 `GraphReader`。

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- `lexicon_terms.evidence` JSON 字段继续使用现有结构。

## 6. 上下游影响

### 6.1 上游依赖

- Neo4j 图谱中实体节点、文件路径、关系类型。
- 源文件提供器中的 README 文件。

### 6.2 下游影响

- 导出的 `lexicon.md/csv` 会出现更结构化的项目级概念。
- 依赖项目级词条的后续 MCP/检索能力会获得更可靠 evidence。

## 7. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: 项目级主输入仍可由文档牵引，且缺少模块到项目的蒸馏顺序。
- 后续设计重点: 拆分模块级与项目级概念蒸馏，新增项目拓扑摘要输入和项目 evidence 校验。
