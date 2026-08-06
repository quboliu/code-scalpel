# ADR-0002：词表演进规范（NodeType / EdgeType 增删改流程）

- **状态**：已接受（accepted）
- **日期**：2026-05-25
- **决策范围**：所有对 [ADR-0001](./0001-vocabulary.md) 词表的增、删、改、别名、废弃操作
- **依赖**：[ADR-0001](./0001-vocabulary.md)、[ADR-0003](./0003-vocabulary-coverage-matrix.md)、[ADR-0004](./0004-vocabulary-domain-range.yaml)

---

## 1. 背景

ADR-0001 把 `proto/ir/v1/analysis.proto` 的 18 NodeType + 32 EdgeType 钉为 v1.1 canonical 词表。但词表不是一次性产物：

- 接入新语言（Python / Kotlin / Swift / Rust 深度）会暴露 v1.1 词表的覆盖空白
- 新增合成器（例如更多动态分发桥接）需要新 EdgeType 表达
- 学术界与工业界（CodeGraph、Understand-Anything、CodeGRAG 等）持续演进，新模式可能值得吸收
- 现有词表可能在使用中被发现"语义模糊"或"粒度不当"，需要修订

如果没有正式演进流程，每个新需求都会导致：
- 字符串字面量边类型回潮（绕过 enum）
- 重复造词（两个 PR 各自加 "GoroutineLaunch" 与 "LAUNCHES"）
- 兼容性炸雷（删除某个 EdgeType 让所有存量项目数据失效）
- 跨工具不一致（前端、MCP、Worker 各自维护版本）

本 ADR 规定**词表演进的完整流程、版本号策略、废弃机制、迁移要求**。

## 2. 决策

### 2.1 版本号策略（vocabulary_version）

词表独立 versioning，跟随 semver 三段式：`MAJOR.MINOR.PATCH`。

| 段 | 触发条件 | 兼容性 | 数据迁移 |
|---|---|---|---|
| **MAJOR** | 删除 NodeType / EdgeType；变更某项的语义、domain、range；重命名 enum 值 | breaking | 必须配迁移脚本 + 停写窗口 |
| **MINOR** | 新增 NodeType / EdgeType；新增允许的 domain / range 组合；新增非破坏属性 | 向后兼容 | 不需要数据迁移；旧数据照样有效 |
| **PATCH** | 注释 / 文档 / 命名映射表（不影响 enum）；ADR 内容修订；YAML 描述文字修改 | 完全兼容 | 不需要 |

**v1.1 启动版本**：`vocabulary_version = 1.0.0`（与 v1.1 主版本号解耦——词表自身演化节奏与产品版本无关）。

**落盘位置**：`vocabulary_version` 写在三处，必须保持一致：

1. `proto/ir/v1/analysis.proto`：顶部注释 `// vocabulary_version: 1.0.0`
2. `docs/adr/0001-vocabulary.md` 头部 metadata
3. `pkg/ir/vocab.go`（待生成）：导出 `const VocabularyVersion = "1.0.0"`

升级时三处必须在同一个 PR 同步更新。

### 2.2 新增 NodeType / EdgeType 流程（MINOR）

新增是最常见的演进路径。流程分 6 步：

#### 步骤 1：开 issue 描述需求

GitHub Issue 模板字段（在 `.github/ISSUE_TEMPLATE/vocab-add.md` 提供）：

- **新增类型名**（例如 `EDGE_TYPE_OVERRIDES`）
- **语义说明**：用 1-3 句话讲清楚"这条边/这个节点表达什么"
- **域（domain）**：该 EdgeType 的合法 source NodeType 列表（仅 EdgeType 需要）
- **范围（range）**：该 EdgeType 的合法 target NodeType 列表（仅 EdgeType 需要）
- **基数（cardinality）**：one-to-one / one-to-many / many-to-many（仅 EdgeType 需要）
- **跨语言映射**：在 Go / Java / Rust / Python / TypeScript 各自怎样产出（哪些能产、哪些不能、为什么）
- **现有词表为什么不够**：必须解释为何不能用 REFERENCES / CALLS 等通用边覆盖；如果可以复用，应当复用
- **向后兼容性确认**：新增是否破坏已有 Cypher 查询、MCP 工具、前端常量
- **benchmark 影响**：新增是否会显著改变 P0.4 retrieval benchmark 的分布（例如新增高频边会让 token 预算估算失准）
- **参考来源**：CodeGraph / Understand-Anything / 学术论文里有没有先例（避免造词）

#### 步骤 2：原型实现

在 feature branch（命名 `feat/vocab-<edge-or-node-name>`）落地：

1. 在 `proto/ir/v1/analysis.proto` 追加 enum 值（**禁止改已有 enum 数值**——proto3 的 wire format 依赖数值稳定）
2. 在 [ADR-0004](./0004-vocabulary-domain-range.yaml) 追加 domain/range 约束
3. 在 [ADR-0003](./0003-vocabulary-coverage-matrix.md) 跨语言矩阵追加一行
4. 在 [ADR-0001](./0001-vocabulary.md) §2.2 / §2.3 追加一行（含 Neo4j 关系名）
5. 在 `pkg/graph/neo4j/edge_naming.go` 追加映射条目
6. 至少一个 Worker 真实产出该类型（不允许"占位但无人产"——参考 §2.7 dead vocab GC）

#### 步骤 3：三方评审签字

PR 必须有以下三个角色的 approval：

| 角色 | 关注点 |
|---|---|
| **Worker owner**（Go / Java / Rust analyzer 至少一位） | 是否能在静态分析中可靠产出；与现有 IR converter 是否冲突；命名是否符合本语言惯例 |
| **Neo4j writer owner** | 关系名是否符合命名约定；是否引入新的兼容映射（**禁止**——见 ADR-0001 §2.4 决策）；存量数据迁移是否需要 |
| **Agent / MCP retrieval owner** | 该类型是否会被 LLM 误用；MCP 工具是否需要新增过滤参数；Agent prompt 是否需要更新 |

三方签字必须在 PR comment 中显式声明（"as Worker owner I approve"），不接受默认 approval。

#### 步骤 4：benchmark dry-run

如果新增 EdgeType 预期会产生 high cardinality（项目级 ≥ 10000 条），必须先在 P0.4 benchmark harness 跑一次 dry-run：

- 在标准 fixture 项目上 build 一次
- 验证 retrieval 工具的 token budget 不被打爆
- 验证 MCP `get_call_path` 类工具的延迟（p95 < 500ms）

low-cardinality 新增可豁免 dry-run，但要在 PR 中声明。

#### 步骤 5：版本升级 + CHANGELOG

升 MINOR 版本号；在 `docs/adr/CHANGELOG.md`（待创建）追加条目：

```markdown
## [1.1.0] - YYYY-MM-DD

### Added
- `EDGE_TYPE_OVERRIDES`（Java/Kotlin 方法覆写）—— [#issue](url) / [#pr](url)
```

#### 步骤 6：归档证据

将上线后 1 周内的实际产出统计（在哪些 Worker 上产了多少条、被哪些 MCP 工具查询过）追加到 issue 关闭说明里。这是"该词表是否真的活着"的存活证据，供后续 dead vocab GC 用。

### 2.3 修改 NodeType / EdgeType 语义（MAJOR）

包括：
- 改 enum 数值（**禁止**，会破坏 proto3 wire format）
- 改 enum 名字（rename）
- 改 domain / range（缩小或扩大允许范围）
- 改 cardinality 约束

流程比新增更严格：

1. 同 §2.2 步骤 1-3，但 PR 描述必须包含 **"语义变更影响半径分析"**：列出所有现存依赖（Worker / writer / MCP / 前端 / Cypher / 存量数据）
2. **必须配迁移脚本**（`scripts/migrate_vocab_v<N>_to_v<N+1>.go`），包含：
   - dry-run 模式：列出会被改动的实体 + 数量
   - apply 模式：实际迁移，必须幂等
   - rollback 模式：可逆
3. **必须有停写窗口**：迁移期间所有 Worker 写入暂停（通过 analysis_runs 状态机控制）
4. **必须公告**：在 PR / Issue / CHANGELOG / `agentic/tasks/<task-id>/05-delivery.md` 都明确写"该改动是 MAJOR breaking"
5. 升 MAJOR 版本号

### 2.4 删除 NodeType / EdgeType（MAJOR）

删除走 **deprecated → 1 个 MINOR 周期 → 删除** 的标准流程，**不允许**直接删：

1. **Deprecation 标记**（MINOR 版本）：
   - 在 proto enum 上加 `// DEPRECATED in v<N>.<M>: use <ALTERNATIVE> instead.` 注释
   - 在 ADR-0001 对应条目上加 "🚫 deprecated since v<N>.<M>" 标记
   - Worker 输出该类型时打 warning log（不阻塞）
   - 在 MCP retrieval 工具中明确不再返回该类型（如有过滤）
2. **存活观察期**：至少 1 个 MINOR 版本周期（通常 ≥ 4 周）。期间统计还有哪些 Worker / 项目在产出该类型；如果归零，进入删除。
3. **删除 PR**（MAJOR 版本）：
   - 从 proto enum 移除（**注意 proto3 reserved 关键字**：必须 `reserved <number>;` 占位，防止后续 enum 数值被复用）
   - 同步从 ADR-0001 / 0003 / 0004 / edge_naming.go 移除
   - 跑迁移脚本，把存量数据中该类型重命名为替代类型（如果有）或归档到 quarantine

### 2.5 别名机制（同义词归并）

跨语言研究中有时会发现两个 EdgeType 实际是同义词（例如 `EXTENDS` 与 `INHERITS`）。处理流程：

1. 选定 canonical 名（通常选 v1.1 已经存在的那个）
2. 在 ADR-0001 对应条目加 `aliases: [<other-name>]` 注释（非 enum 字段，仅文档）
3. 在 `pkg/graph/neo4j/edge_naming.go` 的 `ParseRelationName` 支持把别名识别为 canonical
4. **禁止**新增 enum 数值给别名——别名只在 wire-format / 查询解析层，不在 IR 层

**例外**：CFG 短名（CFG_TRUE / CFG_TRUE_BRANCH）是 ADR-0001 §2.4 明确规定的唯一历史遗留映射。新增别名禁止再走"短名/长名"分裂模式。

### 2.6 跨版本迁移规范

每次 MINOR 或 MAJOR 升级必须满足：

| 要求 | MINOR | MAJOR |
|---|---|---|
| dry-run 报告（受影响实体数量分布） | 可选 | 必须 |
| 迁移脚本（apply / rollback） | 不需要 | 必须 |
| 停写窗口 | 不需要 | 必须 |
| 存量项目重跑（全量重建） | 不需要 | 可选（视新增/变更类型而定） |
| ADR 文档更新 | 必须 | 必须 |
| CHANGELOG 条目 | 必须 | 必须 |
| 公告给 Agent / MCP 下游 | 可选 | 必须 |

迁移脚本统一放 `scripts/vocab_migrations/v<N>_to_v<M>.go`，命名约定与 GORM migration 类似。

### 2.7 Dead vocab GC

ADR-0001 钉的 18+32 项中，存在"v1.1 引入但实际无 Worker 产出"的项。例如 v1.1 时 `EDGE_TYPE_PANICS_WITH` 在 Java/Rust Worker 都不产出。每个 MINOR 版本发布前，自动跑一次 dead vocab 扫描：

```bash
# 伪代码
for each NodeType / EdgeType in vocab:
    count = neo4j_query("MATCH ... WHERE type(r) = <name> RETURN count(*)")
    if count == 0 across all known projects:
        mark as "dead candidate"
```

dead candidate 不自动删除，而是进入 ADR-0001 的 "🟡 underused" 标记 + 触发讨论。删除走 §2.4 流程。

**为什么不直接删**：dead 可能只是因为接入的项目都不用某语言特性。给它 1-2 个版本周期观察是否仍有用，比"先删后悔再加"成本低。

### 2.8 词表演进的反模式（禁止）

以下做法**禁止**：

1. **字符串字面量边类型** —— 任何代码中出现 `edge.Type = "MY_CUSTOM_EDGE"` 都是反模式，必须走 enum
2. **未走 ADR 直接改 proto** —— ADR 评审是硬约束，绕过即拒 merge
3. **复活已删 enum 数值** —— proto3 reserved 机制阻止，但人工失误偶有发生，code review 必须拦
4. **多 PR 同时改词表** —— 任一时刻只允许一个开放的 vocab-change PR，防止 enum 数值冲突
5. **删除 Worker 产出但不删 enum** —— 必须 §2.7 dead GC 流程
6. **在 Worker 内为了"图谱更丰富"乱产边** —— 每条边必须有明确的查询场景；无场景的边只增噪音

## 3. 评审角色定义

正式登记三角色入口（v1.1 启动时分配）：

| 角色 | 在 v1.1 期间的人选 | 替代人 |
|---|---|---|
| **Worker owner** | Go analyzer 负责人为主，Java / Rust 各有 sub-owner | 项目 lead |
| **Neo4j writer owner** | `pkg/graph/neo4j` 模块负责人 | 项目 lead |
| **Agent / MCP retrieval owner** | `pkg/mcp` / `pkg/agent` 模块负责人 | 项目 lead |

任一角色不可用时，由项目 lead 代签——但代签不能跨角色（不允许同一人签两个角色），否则失去交叉审视价值。

## 4. 评审 SLA

| 词表变更类型 | SLA（PR 开到 first review） | SLA（first review 到 merge） |
|---|---|---|
| MAJOR | 7 天 | 14 天 |
| MINOR | 3 天 | 7 天 |
| PATCH | 1 天 | 3 天 |

超 SLA 由项目 lead escalate；连续超 SLA 触发流程回顾。

## 5. 与外部参考保持同步

CodeGraph、Understand-Anything 的词表演进路径作为参考输入：

- **CodeGraph**（`docs/research/reference-codegraph-research.md` §3.2）：12 EdgeKind 一直保持小而稳，几乎不演进——这是个 anchor point：**词表不应频繁扩张**
- **Understand-Anything**（`docs/research/reference-understand-anything-research.md` §7.3）：35 EdgeType 分 8 类，跨非代码场景（infra / domain / knowledge）——CS v1.1 不引入非代码 EdgeType，相关需求推 v1.2+

每个 MAJOR 升级时，建议过一遍这两个参考的最新 schema，看是否有借鉴价值或需要主动对齐。

## 6. 验收

本 ADR 落地后必须满足：

1. `.github/ISSUE_TEMPLATE/vocab-add.md` 存在且字段完整
2. `pkg/ir/vocab.go` 导出 `VocabularyVersion` 常量
3. `scripts/vocab_migrations/` 目录存在（可空）
4. 任一新词表 PR 经过本 ADR 完整流程才能 merge
5. 至少一次 dead vocab 扫描结果归档（v1.1 ship 前跑一次基线）

## 7. 风险与降级

| 风险 | 概率 | 缓解 |
|---|---|---|
| 三方评审角色不全 / 不响应 | 中 | SLA + escalate；项目 lead 代签兜底 |
| 频繁新增导致词表膨胀（> 50 EdgeType）| 中 | "复用 REFERENCES 兜底" 原则；CodeGraph 12 EdgeKind 为锚点 |
| 迁移脚本写错破坏存量数据 | 高 | dry-run 必须先跑；迁移脚本必须有 rollback 路径；MAJOR 必须停写窗口 |
| dead vocab 扫描误删活着但低频的类型 | 低 | dead GC 不直接删，进入观察期 |
| 别名机制被滥用造成 wire-format 混乱 | 中 | 显式禁止新增别名（除 CFG 历史遗留）|
| 第三方 Worker 接入时跳过 ADR 流程 | 高 | Writer fail-fast 是硬约束；ADR-0001 验收 query 是 CI gate |

## 8. 回滚方案

ADR-0002 流程本身是 process，没有数据回滚。但具体某次 vocab 升级若引发问题：

- **MINOR 升级问题**：把 enum 标 deprecated + 在下个版本删除（走 §2.4）
- **MAJOR 升级问题**：迁移脚本的 rollback 模式必须可用；如果 rollback 不行，紧急 stop-the-world 修复 Worker 出口
- **流程问题**：本 ADR 自身也可被新 ADR 替代——但要 evidence 证明现有流程不工作

## 9. 参考资料

- [ADR-0001](./0001-vocabulary.md)：v1.1 canonical 词表（本 ADR 的演进对象）
- [ADR-0003](./0003-vocabulary-coverage-matrix.md)：跨语言能力矩阵（新增类型必须更新）
- [ADR-0004](./0004-vocabulary-domain-range.yaml)：domain/range 约束（新增类型必须更新）
- `docs/research/v1.1-rd-guidance.md` §2、附录 E/F：v1.1 P0.1 调研与评审纪录
- `docs/research/reference-codegraph-research.md` §3.2：CodeGraph 12 EdgeKind 设计
- `docs/research/reference-understand-anything-research.md` §7.3：Understand-Anything 35 EdgeType 设计
- `docs/research/ontology-in-kg-and-agent.md` §9.1：L1 代码本体的演进建议
- proto3 reserved keyword 规范：[Google protobuf docs](https://protobuf.dev/programming-guides/proto3/#reserved)
- semver 规范：https://semver.org
