# Code review 任务：v1.1 P0 C1+C2 - 词表 ADR + Worker 增量设计 ADR

你是独立的资深 reviewer。请评审以下 v1.1 P0 设计文档。Codex 已经评审过两轮，请你**独立给出意见**。

## 背景

Code Scalpel v1.1 P0 的两套关键设计文档：
- **C1 / P0.1**：词表完整设计（4 份 ADR），把 proto canonical enum 18 NodeType + 32 EdgeType 治理体系化
- **C2 / P0.2**：Worker 增量分析设计（ADR-0005 + migration SQL + 接入文档），从全量重跑到 fingerprint baseline + unchanged-skip + full fallback（注意：v1.1 不做 PARTIAL_UPDATE，因为现有 WriteIRIncremental 会删全项目边）

## 要 review 的文件

请用文件读取工具读这些文件（仓库根目录 `/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel`）：

### C1（词表 4 份 ADR，~1192 行）
1. `docs/adr/0001-vocabulary.md`（320 行）—— 18 NodeType + 32 EdgeType 完整词表 + CFG_TRUE_BRANCH/CFG_TRUE 短名冲突 ADR 方案 A
2. `docs/adr/0002-vocabulary-evolution.md`（274 行）—— 演进规范：PR 模板 / semver / 防"短名扩散"保护
3. `docs/adr/0003-vocabulary-coverage-matrix.md`（225 行）—— 跨语言能力矩阵（Go / Java / Rust × 50 类型）
4. `docs/adr/0004-vocabulary-domain-range.yaml`（373 行）—— SHACL-style domain/range 约束 32 条边全覆盖

### C2（Worker 增量设计，~1477 行）
5. `docs/adr/0005-incremental-analysis.md`（1116 行）—— 完整设计 ADR（吸收 codex 两轮 5 个 blocker）
6. `internal/database/migrations/v1.1_fingerprints.sql`（121 行）—— analysis_runs + project_file_fingerprints schema
7. `pkg/worker/incremental_design.md`（240 行）—— Worker 接入"路线书"

## 评审要求

### 必查（blocker 候选）
1. **ADR-0001 完整性**：18 NodeType + 32 EdgeType 是否真的覆盖所有 v1.0 已用类型？CFG_TRUE_BRANCH/CFG_TRUE 方案 A（兼容映射）是否真的避免了未来"新增类型继续用短名"的扩散风险？
2. **ADR-0002 演进规范可执行性**：PR 模板是否真的能让"新增 EdgeType"的提交者答到关键问题？semver 规则是否合理？
3. **ADR-0003 矩阵实用性**：Go / Java / Rust × 50 行格表是否真的对每个语言的实际 analyzer 能力做了准确填写？还是停留在"理论应该支持"？
4. **ADR-0004 SHACL 约束完整性**：32 条边的 domain/range 是否每条都标注？是否有逻辑矛盾（如 A 在 X 类型边的 domain 又同时在 Y 类型边的 target）？
5. **ADR-0005 增量分析正确性**：
   - 状态机（analysis_runs 表的 status enum + transition）是否完备？
   - CAS pattern（latest_successful_run_id 防并发覆盖）是否真的避免竞态？
   - session-level advisory lock 双 key (hi, lo) 是否真的能在 2^128 空间避免碰撞？
   - unchanged-skip 路径如何回滚到 full fallback？failure 处理是否完备？
6. **v1.1_fingerprints.sql 正确性**：
   - 索引是否够（按 project_id + fingerprint 查询是否 O(log n)）
   - CHECK 约束是否合理
   - 回滚段（DROP）是否真的可逆

### 应查（nit）
- 文档语言（必须是新加坡中文，不应整篇英文）
- ADR 内部一致性（互相引用是否对得上）
- 是否有未定义的术语（"strong edge" / "static provenance" 等是否首次出现就解释）
- 工程师接入指南（incremental_design.md）的可操作性

### 不查
- 是否符合 v1.1 指导书大方向（已对齐）
- 是否值得做 P0（已决定）

## 输出格式

```markdown
## Agy r3 review · 段 3 C1+C2（词表 + 增量设计）

### 总体评级
[Production ready / Approve with notes / Needs revision before kickoff]

### Blocker（kickoff 前必修）
1. [文件:行号 / 章节号] 问题描述 + 建议修法
...

### Nit（建议但非阻塞）
1. ...

### 与 Codex 的差异
（如有独立见解明确指出）
```

请独立、严格、不绕弯。