# Code review 任务：v1.1 P0 X1 - 词表 validation 实施

你是独立的资深 reviewer。请评审以下 v1.1 P0.1 实施改动。Codex 已经评审过两轮（结论 Needs revision before kickoff，3 个 blocker），请你**独立给出意见**，不要被 Codex 立场带偏。

## 背景

Code Scalpel v1.1 P0.1 要把 Neo4j 写入的词表收口到 proto canonical enum（18 NodeType + 32 EdgeType in `proto/ir/v1/analysis.proto`）。本次改动：
- 加白名单校验
- 删除 silent fallback（旧版本未识别 EdgeType → `RELATED`，未识别 NodeType → `Unknown`）
- 给所有静态边自动标 `provenance=static`
- 短名兼容映射（CFG_TRUE_BRANCH → CFG_TRUE 等历史短名）
- 历史数据迁移脚本

## 要 review 的文件

请用文件读取工具读这些文件（仓库根目录是当前工作目录）：

1. `pkg/graph/neo4j/vocab_validator.go`（新，48 行）—— enum 白名单 + ValidateNodeType / ValidateEdgeType
2. `pkg/graph/neo4j/edge_naming.go`（新，25 行）—— CFG 短名兼容映射
3. `pkg/graph/neo4j/vocab_validator_test.go`（新，62 行）—— 单测
4. `pkg/graph/neo4j/writer.go`（改，+25/-69）—— diff 见下面 git 命令；review 时关注：每处 enum 用前是否都有 validation、是否真的删了所有 Unknown/RELATED fallback、setDefaultEdgeProps 是否完备
5. `scripts/migrate_v1.1_vocab.go`（新，325 行）—— 历史 Neo4j 数据扫 + 修

读 writer.go 全文 + 其余文件全文。可以用 `git log -1 -p pkg/graph/neo4j/writer.go` 看完整 diff，或直接 read 当前版本对照 commit `3a806a4^`。

## 评审要求

请基于以下维度给出意见：

### 必查（blocker 候选）
1. **vocab_validator.go 完备性**：白名单是否真的覆盖所有 enum？是否漏校验 UNSPECIFIED？SHACL-style domain/range 约束（ADR-0004 定义的 32 条边的两端类型约束）是否在这一层实现？如果没实现，**是否是 blocker**？
2. **migrate_v1.1_vocab.go 原子性**：325 行迁移脚本，是否有 dry-run 模式？是否能 rollback？批量更新中途失败如何处理？
3. **writer.go fail-fast 完备性**：是否还有任何隐藏的 silent fallback？

### 应查（nit / suggestion）
- 代码风格 / 命名 / 错误信息可读性
- 测试覆盖率（边界 case 是否够）
- 性能（白名单 map 是否 O(1)）
- 与现有 codebase 的一致性

### 不查
- 单元测试是否真跑（codex 跑过了）
- 是否符合 ADR-0001/0002/0003/0004 大方向（Claude 已经对齐过）

## 输出格式

```markdown
## Agy r3 review · 段 1 X1（vocab 实施）

### 总体评级
[Production ready / Approve with notes / Needs revision before kickoff]

### Blocker（kickoff 前必修）
1. [文件:行号] 问题描述 + 建议修法
2. ...

### Nit（建议但非阻塞）
1. ...

### 与 Codex 的差异
（如果你对某点 Codex 有不同看法，明确指出）
```

请独立、严格、不绕弯。