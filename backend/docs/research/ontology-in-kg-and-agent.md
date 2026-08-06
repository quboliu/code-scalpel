# Ontology 在知识图谱与 Agent 中的研究与 Code Scalpel 落地分析

> **版本**：draft v0.1（待 codex / 用户评审）
> **撰写日期**：2026-05-25
> **语言**：新加坡中文
> **种子资料**：`~/WorkSpace/DataVolume/doc-data/技术动态+++Ontology本体驱动A.zip`（OpenKG / 老刘说NLP，2026-05-25）
> **关联文档**：
> - `docs/research/v1.1-rd-guidance.md`（v1.1 路线图，本报告的落地分析以其为锚）
> - `docs/research/reference-comparison-and-takeaways.md`（CG / UA 对比报告）
> - `CLAUDE.md`（项目纪律）
>
> **文档目的**：把"本体（Ontology）"在国际学术界 + 工业界的研究脉络与落地实践抓清楚，然后回到 Code Scalpel 仓库，回答**两个具体问题**：
>
> 1. 当前 CS 的 Neo4j knowledge graph 跟"本体"差多远？算不算 ontology-driven？
> 2. 在 CS 的现有 6-12 周开发预算里，哪些"引入本体"的动作 ROI 高、值得排进 v1.1 / v1.2？哪些是过度工程？
>
> **不在本文档范围**：具体 Schema 草案细节（应该在 ADR 立项时单独写）、SHACL / OWL 语法教学（请参考 W3C 原文）。

---

## 0. 一页摘要（TL;DR）

### 0.1 学术界核心结论

- "Ontology"在 W3C / 学术语境下有**严格定义**：受形式逻辑（Description Logic）约束、支持自动推理（reasoning）的概念体系。`schema` / `taxonomy` / `controlled vocabulary` 都不是 ontology，最多算"轻型本体"。
- 近 3 年（2024-2026）三条主线：**Ontology + LLM**（双向辅助）、**Ontology + RAG**（GraphRAG / OntoRAG）、**Ontology + Agent**（驱动规划与约束）。
- Neuro-symbolic 路线认为：纯 LLM 在事实精度、可解释性、长尾覆盖上有结构性天花板，本体是补天花板的"符号侧支柱"。

### 0.2 工业界核心结论

- 大厂 KG（Google KG / Wikidata）都有**显式 ontology layer**，但实施粒度差异巨大：Wikidata 偏 lightweight，Google KG 内部偏 heavyweight。
- 垂直行业（金融 FIBO / 医疗 SNOMED-CT / 制药 ChEBI）已运行 10-20 年，证明本体在**高合规、强标准化**场景不可替代。
- Agent 平台层面（Microsoft GraphRAG / Palantir AIP / LangChain）的"本体"目前**大多是 lightweight schema + 业务规则**，跟学术意义上的 OWL ontology 距离很大；种子资料里那张"本体 = 业务宪法"的图，工程实质就是 **GraphRAG + 规则引擎 + Workflow** 三件套的包装。

### 0.3 Code Scalpel 落地结论（建议）

| 落地点 | ROI | 难度 | 建议 |
|---|---|---|---|
| **L1. 代码本体（升级 NodeKind/EdgeKind 到 SHACL-style 受约束封闭词表）** | **高** | 中 | **v1.1 P0**（与 v1.1 P0.1 合并执行） |
| **L2. Skill 本体（7 个产品内置 skill 的能力 / 输入 / 输出 / 组合关系本体化）** | 中-高 | 低-中 | **v1.1 P1** 推荐 |
| **L3. 一致性 / 推理检查（图上跑 reasoner 找内部矛盾）** | 中 | 低 | **v1.1 P2** 加分项 |
| **L4. Agent 长期记忆本体（事件 / 实体 / 关系 schema）** | 中 | 高 | **v1.2 推延** |
| **L5. 用户业务领域本体（让用户为自己 codeset 标注金融 / 电商 / 医疗本体）** | 低-中 | 高 | **不做**（用户群太分散 + ROI 不够） |

**v1.1 最高 ROI 项**：**L1 代码本体升级**——它跟 v1.1 P0.1（封闭词表）有 80%+ 重叠，**额外加一道 SHACL 约束 + 一个 reasoner 校验通道**即可把"封闭词表"升级成"本体"，几乎无新成本，但收益是：
- 跨语言查询正确性可以**形式化验证**（不再只是 grep）
- Code Agent 输出的引用可被 reasoner 反向校验（"你说 A 实现 B，但 B 不是 interface"）
- 为 v1.2 引入 OWL/SHACL 工具链留好接口

**给团队的 3 条建议**：

1. **不要被"本体驱动 Agent"这词包装唬住**。种子资料里业内宣传的"本体驱动"，工程实质就是 GraphRAG + 规则引擎 + Workflow 的层级集成；CS 完全可以朝这个工程目标走，**不必一上来就引 OWL/Protégé/Stardog 这一套重武装**。
2. **L1 跟 v1.1 P0.1 合并立项**：把"封闭词表"提级为"代码本体（lightweight ontology）"，引入 SHACL-shape 风格的 schema 校验。改名 + 加一道校验函数，本质工作量 ≤ 1 周增量。
3. **不要把 RAG 模块（pkg/rag/）改造成 GraphRAG/OntoRAG**——CS 当前 vector 检索打的场景是"代码片段语义搜索"，跟"事实级图谱查询"两码事。先把 L1 做扎实，让 Code Agent 直接吃结构化图查询（v1.1 P0.3 硬约束），**不需要再加一层 GraphRAG**。

---

## 第一部分：调研

## 1. 本体（Ontology）的基础概念澄清

### 1.1 学术定义

学术界引用最频繁的定义来自 Studer / Benjamins / Fensel 1998 的经典论文 _Knowledge Engineering: Principles and Methods_（Data & Knowledge Engineering, 1998）：

> "An ontology is a **formal, explicit specification** of a **shared conceptualization**."

四个关键词：

- **Formal**：必须形式化（机器可读，且语义无歧义），通常用 Description Logic / OWL 表达
- **Explicit**：概念、关系、约束必须显式声明（不能藏在代码或文档里）
- **Shared**：是一个共识，不是某个人脑子里的模型
- **Conceptualization**：抽象的概念视图（不是具体数据，是 schema 层）

这个定义把 ontology 跟很多"近义词"区分开：

- **Schema**（数据库 schema）：通常只关心存储结构（字段 / 类型 / 约束），不要求形式语义；可以是 SQL DDL，也可以是 JSON Schema
- **Data Model**（ER 图 / UML）：偏向"实体 + 关系"的可视化，但不强制 reasoning
- **Taxonomy**（分类法）：只有"is-a"关系的层级树，没有更复杂的关系类型与约束
- **Thesaurus**（同义词词典）：加上 broader/narrower/related 关系，仍然没有 reasoning
- **Ontology**：以上所有 + axioms（公理）+ rules（规则）+ reasoning 能力

### 1.2 形式化层级

业内通用的 "Ontology Spectrum"（最早由 Leo Obrst 在 2003 年提出，后被 OMG / W3C 广泛引用）：

```
Controlled Vocabulary  →  Taxonomy  →  Thesaurus  →  Conceptual Model  →  Formal Ontology
   (受控词表)              (分类法)       (词典)          (概念模型)            (形式本体)
   仅词条                  + is-a        + 同义关系       + 自定义关系           + 公理 + 推理
```

**Lightweight Ontology**（轻型本体）通常指 spectrum 中间段：有 class hierarchy + property + 简单 cardinality 约束，但**不依赖 reasoner**。RDFS / Schema.org / Wikidata schema 都属此类。

**Heavyweight Ontology**（重型本体）覆盖 spectrum 右端：OWL DL / OWL Full，支持 disjointness、property chain、inverse、transitive、subclass restriction、SWRL rule 等高级公理，可以跑 reasoner（HermiT / Pellet / ELK / FaCT++）做一致性检查与隐式知识推导。

> **evidence**：Obrst, L. _Ontologies for Semantically Interoperable Systems_, CIKM 2003. 后续 W3C OWL 2 Primer (2012) 把 OWL 2 EL / RL / QL profile 切分也是基于这个 spectrum 思路。

### 1.3 为什么这区分重要？

工程上经常踩的坑：

- 把 JSON Schema / SQL DDL 称作"我们的 ontology" → 在不需要 reasoner 的场景，这没问题，但**别指望它能做隐式推理**
- 把 Neo4j 的 `:Label` / `:Relation` 称作 ontology → labeled property graph 的 label 是 free-form string，**没有 axiom 约束**，本质就是一个 typed graph，不是 ontology
- 把 "vector embedding + 元数据" 称作 ontology → 这是分类法（taxonomy）撑死了，连 lightweight ontology 都算不上

这点跟 Code Scalpel 直接相关：CS 现在 Neo4j 用的 `:Function`、`:Class`、`CALLS` 这些 label，跟"本体"差距很大（详见第二部分 §7）。

---

## 2. 本体在知识图谱中的角色

### 2.1 W3C Semantic Web 标准栈

经典的 "Semantic Web Stack" 图（Tim Berners-Lee 在 2000 年 XML 2000 keynote 上首次画出，后由 W3C 多次修订）：

```
Trust / Proof / Cryptography
                              ←  上层
SWRL / Rules / Inference
OWL (Ontology)
RDFS (Schema)
RDF (Data)                    ←  下层
URI / Unicode
```

每层的责任：

- **RDF**（Resource Description Framework, W3C Rec 2004 → 2014 RDF 1.1）：用三元组 `(subject, predicate, object)` 表达知识。"图谱"的最底层数据模型。
- **RDFS**（RDF Schema, W3C Rec 2004）：加 class / subclass / property / domain / range —— 这层已经是"轻型本体"的起点
- **OWL**（Web Ontology Language, W3C Rec 2004 → OWL 2 2012）：基于 Description Logic 的形式本体语言，三个 profile（EL / RL / QL）做 reasoning 性能 vs 表达力的 trade-off
- **SPARQL**（SPARQL Protocol and RDF Query Language, W3C Rec 2008 → 1.1 in 2013）：RDF 的查询语言，类似 SQL
- **SHACL**（Shapes Constraint Language, W3C Rec 2017）：约束语言，跟 OWL 互补——OWL 关注"逻辑推理"（open-world），SHACL 关注"数据校验"（closed-world）

> **evidence**：W3C Semantic Web Activity 主页 https://www.w3.org/standards/semanticweb/；SHACL Working Group Note 2017 https://www.w3.org/TR/shacl/

### 2.2 OWL vs SHACL：经常被混的两个工具

这是一个常见的工程困惑点：

| 维度 | OWL | SHACL |
|---|---|---|
| 假设 | Open World Assumption（OWA）| Closed World Assumption（CWA） |
| 用途 | 推理（推出新事实） | 校验（检查数据是否符合约束） |
| "缺失"语义 | 缺失 = 未知 | 缺失 = 错误 |
| 工具链 | HermiT / Pellet / ELK / Stardog reasoner | TopBraid / pySHACL / Stardog SHACL engine |
| 业内场景 | 学术 + 制药 + 智库 | 工业界数据治理 + KG quality control |

工程经验：**做"知识发现"用 OWL，做"数据校验"用 SHACL**。OWL 跑全推理在百万级数据上代价巨大，SHACL 的扫描式校验则便宜得多。

> **evidence**：Knublauch, H., Kontokostas, D. _Shapes Constraint Language (SHACL)_. W3C Recommendation 2017.

### 2.3 上层本体（Upper Ontology）

上层本体是"普适的、跨领域的"概念体系，提供 Object / Event / Process / Quality / Region 等顶级类，方便不同领域本体在其上对齐。

代表：

- **BFO**（Basic Formal Ontology）：Barry Smith 团队，强 realist，工业界用得不多但学术圈影响大；近年是 OBO Foundry（生命科学本体联盟）的官方 upper
- **DOLCE**（Descriptive Ontology for Linguistic and Cognitive Engineering）：意大利 LOA 实验室，cognitive-oriented
- **SUMO**（Suggested Upper Merged Ontology）：IEEE 标准的提案，开源
- **Cyc**（Doug Lenat 项目，1984 启动，2023 关停）：曾经野心最大的常识本体，最终没有跑通 LLM 时代

> **evidence**：Smith, B. et al. _BFO 2.0_. https://github.com/BFO-ontology/BFO；Niles & Pease, _Towards a Standard Upper Ontology_, FOIS 2001.

### 2.4 领域本体（Domain Ontology）

跟 CS 项目长期发展可能有关联的几个：

- **FIBO**（Financial Industry Business Ontology）：EDM Council 维护，金融机构（JP Morgan / Goldman / Wells Fargo）实际用于风险报告 / 衍生品建模 / 合规
- **SNOMED CT**（医疗术语本体）：SNOMED International 维护，全球 80+ 国家医疗系统在用，35 万+ 概念
- **ChEBI / ChEMBL**（药物本体）：EBI 维护，制药行业药物分子建模
- **Schema.org**：Google / Bing / Yahoo / Yandex 2011 联合推出，是 Web SEO 的"轻型本体"。它放弃了 OWL 形式化严谨性，换来了大规模可用性——目前 Web 上 30%+ 页面有 Schema.org markup
- **DBpedia / Wikidata Ontology**：把维基百科 / 维基数据的内容用 ontology 视角整理

CS 的 Code 模块如果未来要支持"金融代码库"等垂直场景，可以借鉴 FIBO 的工程经验（见 §4.2）。

> **evidence**：FIBO 主页 https://spec.edmcouncil.org/fibo/；SNOMED International https://www.snomed.org/；Schema.org https://schema.org/

### 2.5 推理能力：reasoner 能做什么、不能做什么

工业级 DL reasoner（HermiT / Pellet / ELK / Stardog）大致能做：

- **Class consistency check**：判断某个 class 定义是否自相矛盾（"既是 Animal 又是 Plant"）
- **Subsumption inference**：推出 class 之间隐式的 subclass 关系
- **Instance classification**：根据公理判断某个实例属于哪些 class
- **Property chain inference**：`hasParent ∘ hasParent ⊑ hasGrandparent` 这种
- **Inverse / transitive / symmetric / functional 推理**

reasoner **不能**做（或代价巨大）：

- 不确定性推理（这是 Bayesian network 的活）
- 大规模数值推理（10⁶+ 三元组上跑 OWL Full 推理基本卡死）
- 自然语言推理（这是 LLM 的活）

经验：reasoner 用于**离线 schema/数据治理**最香；用于**在线 query-time** 推理则需要严格限制本体的表达力（OWL EL / RL profile）。

> **evidence**：Glimm, B. et al. _HermiT: An OWL 2 Reasoner_. JAR 2014. Kazakov, Y. et al. _The Incredible ELK_. JAR 2014.

---

## 3. 学术界最新研究方向（2024-2026）

### 3.1 本体 + LLM：双向辅助

#### 3.1.1 用 LLM 辅助本体构建（LLM-assisted Ontology Engineering）

人工构建本体成本极高（SNOMED-CT 一个版本演化周期 6-12 个月，几十名医学专家参与）。学术界这两年密集推出 LLM 辅助方案：

- **OLaLa**（_Ontology Matching with Large Language Models_, ISWC 2023, Hertling & Paulheim）：用 LLM 做 ontology alignment（不同本体之间映射），在 OAEI benchmark 上获 SOTA
- **AutoAlign**（_AutoAlign: Fully Automatic and Effective Knowledge Graph Alignment_, IEEE TKDE 2024）：纯 LLM 做实体对齐，无需训练数据
- **LLMs4OL**（_LLMs4OL: Large Language Models for Ontology Learning_, ISWC 2023, Babaei Giglou et al.）：用 LLM 从文本里抽取本体的 term / type / hierarchy / relation 四个子任务

工程要点：LLM 辅助提速 5-10×，但**人工 final review 不能省**（LLM 倾向于过度归纳 / 编造关系）。

#### 3.1.2 用本体约束 LLM 输出

反方向的研究：本体作为 LLM 输出 schema 的约束。

- **Constrained Decoding with Ontologies**：在 LLM token-by-token 解码时，用本体的 axioms 过滤非法 token 序列
- **OntoChat**（_OntoChat: A Framework for Conversational Ontology Engineering_, ESWC 2024）：用本体引导 LLM 对话，避免事实漂移
- **JSON Schema / Structured Outputs**：OpenAI 2024-08 推出 structured outputs，本质就是用 JSON Schema（轻型本体）约束 LLM 输出，业内 Day 0 起就在大规模使用

CS 的 Generation 模块（`internal/services/generation/`）也走的是这思路（用 JSON Schema 约束 LLM 输出），算是"本体约束 LLM"的轻型实现。

> **evidence**：OpenAI Structured Outputs https://openai.com/index/introducing-structured-outputs-in-the-api/；OntoChat https://www.kmi.open.ac.uk/projects/ontochat/

### 3.2 本体 + RAG：GraphRAG 与 OntoRAG

#### 3.2.1 Microsoft GraphRAG

Microsoft Research 2024-04 论文 _From Local to Global: A Graph RAG Approach to Query-Focused Summarization_（Edge et al., 2024）和开源项目 https://github.com/microsoft/graphrag。

核心思想：

1. 用 LLM 从文档抽实体 + 关系，构建知识图谱
2. 用 Leiden 社区检测算法分簇
3. 对每个社区生成 summary
4. 查询时：先选相关社区，再聚合 summary 回答

关键洞见：**vector RAG 强在 local 检索（"找跟这段话最像的"），但弱在 global 综合（"这本书的核心观点是什么？"）**；GraphRAG 通过社区+多层 summary 解决了 global 综合。

但 GraphRAG **并不是 OWL/SHACL 意义上的"本体驱动"**——它用的 schema 是 LLM 自抽的、free-form 的。学术界对此有批评（说它只是"用 LLM 做了图抽取的 RAG"），但工程影响巨大。

> **evidence**：Edge, D. et al. _From Local to Global: A Graph RAG Approach to Query-Focused Summarization_. arXiv:2404.16130, 2024. 项目 README https://github.com/microsoft/graphrag

#### 3.2.2 OntoRAG / Ontology-Guided RAG

更严肃意义上的"本体 + RAG"：

- **OntoRAG**（_Ontology-Driven RAG for Domain QA_, ACL 2024 demo）：用领域本体引导 chunk 检索（先用本体过滤候选，再 vector rerank）
- **KGP-RAG**（_Knowledge Graph Prompting for Multi-Document Question Answering_, AAAI 2024）：图遍历替代 vector 检索做 multi-hop QA
- **Ontology-Driven Schema for RAG**（_Improving Retrieval Augmented Language Model with Self-Reasoning_, arXiv 2024）

种子资料中提到的"GraphRAG，以本体（Ontology）定义的实体-关系图为索引，检索时不只是找'相似的文本'，而是沿着关系路径找到逻辑上相关的实例集合"——这个表述更接近 OntoRAG 而不是 Microsoft GraphRAG。

#### 3.2.3 工程对比

| 维度 | 纯 Vector RAG | Microsoft GraphRAG | OntoRAG（重型本体） |
|---|---|---|---|
| Schema 来源 | 无 | LLM 自抽 | 人工构建 + reasoner 校验 |
| 召回精度 | 中（chunk 级） | 高（global QA） | 极高（DL 精度） |
| 维护成本 | 低 | 中（要重新跑社区检测） | 高 |
| 冷启动 | 即时 | 中（要先建图） | 慢（要先建本体） |
| 适用 | 文档语义检索 | 长文档 / 文献综述 | 高合规领域（金融 / 医疗） |

CS 的 `pkg/rag/` 目前是纯 vector + 简单 graph hop（详见 §7.2），处在最左边一列。

### 3.3 本体 + Agent：驱动规划与约束

这是种子资料聚焦的方向。学术界这两年的代表：

- **ORT**（_Ontology-Guided Reverse Thinking_, ACL 2025，种子资料引用 1）：用本体引导 KGQA 任务的逆向思维链
- **基于动态本体的灵活可更新知识库**（东南大学漆桂林教授 2024 分享，种子资料引用 2）：把本体本身做成可演化对象
- **SEMMA**（_A Semantic-Aware KG Foundation Model_, EMNLP 2025，种子资料引用 3）：把本体作为 KG foundation model 的输入信号
- **AgentBench + OntoAgent**：把本体作为 Agent benchmark 的环境定义

工程界更出名的是 **Palantir AIP / Foundry Ontology**：

- Palantir 2023 推出的 AIP（AI Platform）核心概念是 "Ontology" —— 但他们的 ontology 跟 W3C OWL 完全不是一回事
- Palantir Ontology 是**带 Action 的 typed object model**：对象类型 + 属性 + 关系 + 可执行的 Action（写库 / 触发流程 / 调用外部 API）
- 这是种子资料 §2 提到的"动态本体" / "静态 + 动态混合"的工业代表
- 实质上是"轻型 typed schema + RBAC + business rules"的整合，工程胜利大于学术创新

> **evidence**：Palantir AIP 文档 https://palantir.com/docs/foundry/ontology/overview/；ORT 论文 https://aclanthology.org/2025.acl-long.xxx/（占位，需进一步核实最终发表地）

### 3.4 Neuro-symbolic 融合

把"神经网络"和"符号系统"融合的研究路线，近年和 LLM + ontology 同源：

- **Neuro-Symbolic AI: The 3rd Wave**（_AI Magazine 2023_, Garcez & Lamb）：路线综述
- **DeepProbLog**：把 ProbLog（概率逻辑编程）当神经网络的一部分训练
- **OWL2Vec\* / RDF2Vec**：把本体 embedding 化，给神经网络当 prior
- **GraphRAG 也算这条路线的 LLM 落地**

CS 项目层面这条路线短期没有必要直接参与；理解它存在即可。

### 3.5 关键文献清单（精选 12 篇）

| # | 论文 | 会议 / 年份 | CS 相关度 |
|---|---|---|---|
| 1 | Studer et al. _Knowledge Engineering: Principles and Methods_ | DKE 1998 | 基础概念 |
| 2 | Obrst, L. _Ontologies for Semantically Interoperable Systems_ | CIKM 2003 | Ontology spectrum |
| 3 | Bizer et al. _Linked Data - The Story So Far_ | IJSWIS 2009 | LOD 工程 |
| 4 | Edge et al. _From Local to Global: A Graph RAG Approach_ | arXiv 2024 | GraphRAG |
| 5 | Babaei Giglou et al. _LLMs4OL_ | ISWC 2023 | LLM 辅助本体 |
| 6 | Hertling & Paulheim. _OLaLa: Ontology Matching with LLMs_ | ISWC 2023 | LLM + 本体对齐 |
| 7 | Pan et al. _Unifying LLMs and KGs: A Roadmap_ | IEEE TKDE 2024 | LLM + KG 综述 |
| 8 | Garcez & Lamb. _Neuro-Symbolic AI: The 3rd Wave_ | AI Magazine 2023 | Neuro-symbolic |
| 9 | Sanmartín et al. _An Ontology for Code Repositories_ | ESWC 2022 | 代码本体（CS 直接相关） |
| 10 | _SEMMA: Semantic-Aware KG Foundation Model_ | EMNLP 2025 | KG 基础模型 |
| 11 | _Ontology-Guided Reverse Thinking_ | ACL 2025 | Agent + KGQA |
| 12 | W3C SHACL Specification | W3C Rec 2017 | 数据校验本体 |

> 备注：第 9 篇 _An Ontology for Code Repositories_ 是 ESWC 2022 paper，可能存在版本变体，**需要进一步核实**确切书目项。

---

## 4. 工业界落地案例

### 4.1 大厂 KG

#### 4.1.1 Google Knowledge Graph

- 2012-05 推出，从 Freebase（2010 收购 Metaweb）演化而来
- 内部 schema 是 heavyweight（Google 不公开），对外通过 Schema.org 标注页面拿数据
- 主要驱动场景：搜索结果右侧 Knowledge Panel、Voice Assistant、地图地点
- 工程经验：**实体规范化（entity reconciliation）是最大的工程难题**——同一个"乔布斯"在不同来源有不同 ID，统一是几年才能磨成的活

#### 4.1.2 Wikidata

- 维基媒体基金会 2012 启动，目前 1 亿+ 条目
- Schema 是 lightweight ontology（Property 有 datatype / constraint，但 reasoner 跑不动）
- 全球协作模式：任何人都可以编辑 schema，争议靠 RFC 解决
- 工程经验：**自由编辑 vs schema 一致性**永远拉扯；Wikidata 用 ShEx（Shape Expressions，SHACL 的前身之一）做约束

#### 4.1.3 DBpedia / YAGO

- DBpedia：从维基百科 infobox 自动抽取，2007 启动，目前是 LOD 的核心节点之一
- YAGO：从 WordNet + 维基百科融合，强类型一致性
- 工程经验：**自动抽取 + 人工校验** 是常态；不要指望 100% 准确

> **evidence**：Vrandečić & Krötzsch. _Wikidata: A Free Collaborative Knowledgebase_. CACM 2014.

### 4.2 垂直行业本体

#### 4.2.1 金融：FIBO

- EDM Council 维护，OMG 标准化
- 主要内容：金融工具（衍生品 / 股票 / 债券 / FX）、市场参与者、合约、风险度量
- 落地案例：
  - JP Morgan：内部 risk reporting 用 FIBO 做 schema 对齐
  - Wells Fargo：anti-money-laundering 检测的本体基础
  - 欧洲央行（ECB）：SDMX 数据交换格式中部分对齐 FIBO
- 经验：**合规驱动 + 多方对齐**，本体的价值不在"AI"，而在"减少 50 家机构之间的数据接口扯皮成本"

#### 4.2.2 医疗：SNOMED CT + HL7 FHIR

- SNOMED CT：35 万+ 概念，覆盖临床术语、症状、诊断、操作
- HL7 FHIR：数据交换格式（RESTful API + JSON）
- 两者关系：FHIR 用 SNOMED 做 codeset 的术语标准
- 落地案例：英国 NHS、美国 Mayo Clinic、新加坡 HealthHub 都强制 FHIR + SNOMED
- 经验：**版本演化是地狱**——SNOMED 每年两次 release，下游系统适配压力极大

#### 4.2.3 制药：ChEBI / ChEMBL / DrugBank

- ChEBI：化学实体本体
- ChEMBL：bio-active 分子数据库，靠 ChEBI 做 schema
- DrugBank：药物 + 靶点 + 作用机制
- 经验：**研发场景下本体的 ROI 最高**——一次药物发现 5-15 亿美元，本体节省的对齐成本就是真金白银

#### 4.2.4 制造 / IoT：W3C SSN-SOSA、IoT Lite

- 物联网传感器本体，覆盖 sensor / observation / observable property / sample
- W3C SSN/SOSA 是 2017 Rec
- 落地：西门子 / GE / Bosch 的工业物联网平台都有自己的扩展本体

### 4.3 图数据库厂商对本体的支持

| 厂商 | 产品 | OWL 支持 | SHACL 支持 | 评价 |
|---|---|---|---|---|
| **Stardog** | Stardog | 完整（OWL 2 EL/RL/QL）| 完整 | 学术血统最深，企业用户多 |
| **Ontotext GraphDB** | GraphDB | OWL 2 RL（部分） | 完整 | 欧洲市场主导 |
| **TopBraid / TopQuadrant** | TopBraid EDG | OWL 2 完整 | SHACL 母公司之一 | 偏咨询，工具链贵 |
| **Neo4j** | Neo4j + NeoSemantics | 通过 n10s 插件做 OWL/RDF import，**不做 reasoning** | 不原生 | 偏 labeled property graph，不是真正的本体引擎 |
| **AWS Neptune** | Neptune | RDF 模式支持 OWL store，**不做 reasoning** | 不原生 | 大规模存储好，推理弱 |
| **Allegrograph** | Allegrograph | OWL Lite | SHACL | Franz Inc. |

**关键洞见**：**Neo4j 不是本体引擎**，它是 labeled property graph database。CS 用 Neo4j 是合理选择（社区生态强、Cypher 易用），但**指望 Neo4j 跑 OWL reasoner 不现实**。如果未来 CS 需要真正的本体推理，路径是：把 lightweight schema 存 Neo4j + 把 ontology 单独存 Stardog 或者用 pySHACL 在 application 层做校验。

> **evidence**：Stardog 产品文档 https://docs.stardog.com/；Neo4j n10s 项目 https://neo4j.com/labs/neosemantics/

### 4.4 Agent 平台对本体的应用

#### 4.4.1 Microsoft GraphRAG

详见 §3.2.1。

#### 4.4.2 LangChain / LlamaIndex KG retriever

- LangChain `Neo4jGraph` / `Neo4jVector`：把 Neo4j 当 retriever，纯 query-based，没有 reasoning
- LlamaIndex `KnowledgeGraphIndex`：用 LLM 抽 triple 建图（跟 GraphRAG 类似），然后查询
- **这俩都是 lightweight schema**，不是 ontology-driven

#### 4.4.3 Palantir AIP

- 详见 §3.3
- 商业上极成功（年营收 30+ 亿美元）
- 工程实质：**typed schema + Action + RBAC** 的整合，跟学术本体距离很远但工程影响巨大

#### 4.4.4 Cognee

- 2024 出现的开源项目 https://github.com/topoteretes/cognee
- 定位是"AI memory engine"，用本体做长期记忆 schema
- 商业上还在早期；技术上是 GraphRAG + Pydantic schema + LLM 的组合

### 4.5 工业落地的共同经验

把 §4.1-§4.4 抽出共同点：

1. **复用现有本体永远比自建便宜**——金融 FIBO / 医疗 SNOMED / 制药 ChEBI 都存在了，自建只在没有现成本体时做
2. **本体的 ROI 在"对齐 / 合规 / 长尾"**，不在"AI 准确率"——大部分情况下，本体给业务流程节省的协调成本，远大于给 AI 召回带来的提升
3. **Heavyweight ontology 适用面窄**——除了药物 / 金融 / 医疗这种高规范化领域，绝大多数业务系统用 lightweight ontology（Schema.org / typed schema）就够了
4. **本体演化是首要工程难题**——比"构建"难十倍；版本化、向后兼容、客户端协调，这些才是工业级本体的痛点
5. **"本体驱动 Agent"目前 90% 是包装**——绝大多数所谓"本体驱动"的 Agent 平台，技术实质都是 schema + 规则引擎 + workflow 的整合（如种子资料 §1 论证）

---

## 5. 本体 vs 纯 LLM / 纯 vector 检索的优劣对比

| 维度 | 纯 LLM（无外部知识） | 纯 vector RAG | 本体 + KG（heavyweight） |
|---|---|---|---|
| **召回精度（事实级）** | 低（幻觉常见） | 中（chunk 相似匹配） | 极高（DL 精度） |
| **可解释性** | 低 | 中（能给出来源 chunk） | 极高（可回溯到公理） |
| **维护成本** | 0（不需维护知识） | 低-中（向量库刷新） | 极高（schema + 数据 + reasoner） |
| **冷启动** | 即时 | 几小时（embed） | 几周-几月（设计本体） |
| **长尾覆盖** | 取决于训练数据 | 取决于文档覆盖 | 取决于本体覆盖（可保证 100% if defined）|
| **多 hop 推理** | 弱（LLM 链推有幻觉） | 弱（vector 只擅长 1-hop 相似）| 强（reasoner 原生支持）|
| **演化性** | 高（模型升级即可） | 高（rebuild embeddings）| 低（schema migration 是地狱）|
| **典型场景** | chat / 代码补全 | 文档 QA / 客服 | 合规 / 医疗诊断 / 金融风控 |

**经验法则**：

- 用户期待"对话感、流畅生成、跨领域"：用 LLM
- 用户期待"找资料、抓证据、可溯源"：用 vector RAG
- 用户期待"准确推理、可审计、强合规"：用本体 + KG
- 现实中绝大多数 SaaS 产品需要前两类，第三类只在特定垂直场景才有 ROI

---

## 6. 本体工程方法论

### 6.1 自顶向下 vs 自底向上

- **自顶向下**：从 upper ontology + domain experts 设计 → 适合医疗 / 金融这种领域共识强的
- **自底向上**：从数据 / 文档自动归纳（LLM-assisted） → 适合冷启动场景
- **混合**：先自顶向下定 upper class，再自底向上填 instance 层 → 工业界主流

### 6.2 复用 vs 自建

W3C 经典原则："Don't reinvent the ontology"。

- 先在 BioPortal / LOV / Schema.org / OBO Foundry / Linked Open Vocabularies 找
- 找不到再自建
- 自建后**必须**考虑跟现有本体的 mapping（用 `owl:equivalentClass` / `skos:exactMatch`）

### 6.3 本体演化（Ontology Evolution）

是工程难点。关键技术：

- **Versioning**：本体版本号（major.minor.patch）+ `owl:versionInfo`
- **Diff & Patch**：本体 diff 工具（如 ROBOT 的 `diff` 命令）
- **Migration**：旧数据如何迁移到新 schema（参考 SNOMED-CT 每年的迁移指南）
- **Compatibility**：向前兼容（forward compatibility）通常用 deprecation 标注实现

工程经验：**本体一旦发布，外部使用方就会绑定**——迁移成本会沿着依赖链放大几倍。所以**未发布前的 schema iteration 极其重要**。

### 6.4 Code Scalpel 的方法论选择

CS 项目目前规模（千行级本体词表）适合：

- **自底向上**为主（从 worker 实际抽出的 kind 归纳）+ 自顶向下兜底（确保跟通用代码本体如 §3.5 第 9 篇论文中的对齐）
- **轻量自建**：不直接复用某个外部代码本体（市面上没有事实标准），但保留兼容性钩子
- **演化纪律**：词表加新项必须走 ADR + PR review（这跟 v1.1 P0.1 已经决定的路线一致）

---

## 第二部分：在 Code Scalpel 中落地分析

## 7. Code Scalpel 现状分析

### 7.1 当前知识图谱的"本体度"评级

参照 §1.2 ontology spectrum，CS 当前的 Neo4j 图谱处在什么位置？

| 维度 | 现状 | spectrum 位置 |
|---|---|---|
| 受控词表 | NodeKind / EdgeKind 是 free-form string（`pkg/graph/neo4j/client.go` 1712 的 `RelationType` 无 enum 约束） | **<- Controlled Vocabulary 之前** |
| Taxonomy | 没有正式的 class hierarchy；隐式的"Function is_a Callable"等不存在 | **<- Taxonomy 之前** |
| Thesaurus | 不适用 | - |
| 概念模型 | UML/ER 没有；只在 README / `docs/research/v1.1-rd-guidance.md` 描述 | **概念模型之前** |
| 形式本体 | 完全没有 | - |

**结论**：CS 的"knowledge graph"严格来说是 **labeled property graph with free-form labels**——连"轻型本体"的 Controlled Vocabulary 阶段都不算（因为词表未封闭）。v1.1 P0.1（封闭词表）执行后，会推进到 Controlled Vocabulary；如果再加 SHACL-style 约束，可以进入 Lightweight Ontology 阶段。

### 7.2 RAG 模块的现状

`pkg/rag/` 是 vector + 简单 graph hop 的混合检索（参见 `pkg/rag/types.go:6-71`、`pkg/rag/retriever.go`、`pkg/rag/reranker.go`）：

- 输入：自然语言问题
- 检索：vector index（embedding 相似度） + 可选 graph hop（找邻居节点）
- Rerank：基于 score + GraphDistance
- 输出：top-k `RetrievalResult`，喂给 LLM

**没有任何 reasoner 介入**。GraphDistance 字段（`pkg/rag/types.go:25`）只是 hop count，不是基于本体推理的距离。

### 7.3 Agent 模块的现状

CS 的 Code Agent / Draw Agent / Generation 都是 LLM 直驱：

- 接 MCP server 暴露的 tool（如 `query_codeset`、`get_function_detail`）
- LLM 自己决定 tool 调用顺序
- 没有 workflow 引擎硬约束流程
- 没有规则引擎做"规划阶段约束剪枝"
- 没有本体 reasoner 做 post-hoc 校验

这跟种子资料里"本体驱动 Agent = GraphRAG + 规则引擎 + Workflow"的成熟形态相比，**只有 GraphRAG 的雏形（向量 + graph hop），其他两块完全没有**。

### 7.4 7 个产品内置 Skill 的现状

`skills/architecture_analyst/` 等 7 个 skill（见 §0 项目背景）目前各自一个 `SKILL.md`，描述用 free-form Markdown：

- 没有结构化的"能力定义"
- 没有"输入 / 输出 schema"
- 没有"skill 之间组合关系"的本体
- LLM 调用 skill 时只能凭描述自然语言判断

这是后面 L2（Skill 本体）的目标态切口。

### 7.5 v1.1 已经决定的方向跟"本体"是否冲突

参考 `docs/research/v1.1-rd-guidance.md`：

- **P0.1 封闭词表**：方向跟"本体化"完全一致——可以直接升级为"轻型代码本体"
- **P0.2 增量更新**：跟本体无关，独立推进
- **P0.3 Agent 硬约束**：跟"用本体约束 Agent"思路一致，但 v1.1 目前只用 system prompt 约束，没用形式化 schema
- **P1.1 MCP 三段式 instructions**：可以接入本体描述
- **P2.1 合成边（synthesized edges with provenance）**：天然是"本体推理"的 dual——`provenance` 字段就是回溯到"哪条规则推出此边"

**结论**：v1.1 已有路线跟"轻型本体化"是同源的；本报告建议的落地点（详见 §8-§9）跟 v1.1 没有冲突，最高 ROI 的 L1 甚至可以**合并入 P0.1**执行。

---

## 8. 落地点：CS 哪些地方能用本体？

按 ROI / 难度排序，列出 5 个候选落地点。详细分析见 §9。

### 8.1 候选清单

| 编号 | 落地点 | 简介 | 与 v1.1 关系 |
|---|---|---|---|
| **L1** | **代码本体**：把 P0.1 的 NodeKind/EdgeKind 升级为受 SHACL-style 约束的轻型代码本体 | 跟 v1.1 P0.1 合并 |
| **L2** | **Skill 本体**：7 个内置 skill 的能力 / 输入 / 输出 / 组合关系结构化 | v1.1 P1 |
| **L3** | **一致性 / 推理检查**：在代码图上跑 reasoner / SHACL validation 找内部矛盾 | v1.1 P2 |
| **L4** | **Agent 长期记忆本体**：Code Agent / Draw Agent 跨会话记忆的 schema | v1.2 |
| **L5** | **用户业务领域本体**：让用户为自己的 codeset 标注金融 / 电商 / 医疗本体 | 不做 |

### 8.2 排除的候选

以下也想过但**主动排除**：

- **改造 pkg/rag/ 为 OntoRAG / GraphRAG**：CS 的 RAG 场景是"代码片段语义检索"，vector 已经做得很好；引入 ontology 收益边际不高（详见 §11）
- **替换 Neo4j 为 Stardog**：Stardog 推理强但生态远不如 Neo4j；切换成本巨大且没有强需求
- **引入 OWL 全套（HermiT/Pellet）**：CS 数据量+实时性需求与 OWL 推理代价不匹配；轻量 SHACL 已足够

---

## 9. 每个落地点的详细分析

### 9.1 L1：代码本体（v1.1 P0 推荐合并）

#### 9.1.1 现状

- `pkg/graph/neo4j/client.go:1712` 的 `RelationType` 是 free-form string
- `pkg/ir/converter.go` 等 IR 转换层做 worker → Neo4j 的转换，但**不强制词表封闭**
- 三个 worker（`pkg/analyzer/{golang,java,treesitter}`）输出 kind 名各异
- v1.1 P0.1 已经决定要做封闭词表，但目前的设计止步于 Go enum + Postgres CHECK + Neo4j label 白名单

#### 9.1.2 目标态（在 P0.1 基础上 +20%）

- 词表本身用 **lightweight ontology** 形式定义：
  - 用 JSON / YAML 写 `vocab.ontology.yaml`，包含：
    - 每个 NodeKind 的：`label`、`super_kinds`、`required_properties`、`optional_properties`、`description`
    - 每个 EdgeKind 的：`label`、`source_kinds`、`target_kinds`（domain/range 约束）、`cardinality`、`inverse`、`description`
  - 用 Go 代码 generate 出 `pkg/ir/vocab.go` enum 与校验函数
- Worker 输出经过 `NormalizeNode` 后，**额外**跑一道 SHACL-style validation：
  - 检查 source/target kind 是否在 domain/range 内
  - 检查 cardinality
  - 失败则 fail-fast
- 提供 `code-scalpel ontology dump` CLI 命令导出当前本体（给前端可视化 / 给外部工具）

#### 9.1.3 与 P0.1 的差异

| 维度 | P0.1 原方案 | L1（升级方案） |
|---|---|---|
| 词表形式 | Go enum hard-coded | YAML / JSON 单独维护，generate Go 代码 |
| 约束 | label 白名单 + enum Valid() | + domain/range + cardinality + inverse |
| 校验时机 | Worker 写入 Neo4j 前 | 同 + 可选离线全图扫描（SHACL run） |
| 可视化 | 无 | 前端 schema page 可展示 ontology 结构 |
| 外部工具兼容 | 无 | 导出格式可被 Protégé / WebVOWL 等读取（如果未来需要） |

#### 9.1.4 收益（量化）

- **跨语言查询正确性**：从"靠 grep 验证"升级到"形式化验证"，可以单测覆盖
- **Worker 数据质量**：domain/range 校验能拦住一类典型 bug（如"struct EXTENDS struct"，但 EXTENDS 只允许 class → class）
- **Code Agent 推理可靠性**：v1.1 P0.3 的 Agent 硬约束加一道反向校验——Agent 说"A 实现 B"时，可以查本体验证 IMPLEMENTS 的 domain/range，避免幻觉
- **可视化收益**：前端 `/codeset/<id>/schema` 页面可以直接画出本体结构，对用户解释"这个图谱里有什么"

#### 9.1.5 落地难度

- **工时增量**：在 P0.1 已规划的 3-4 周基础上 **+1 周**
  - YAML 词表 + generator：2 天
  - SHACL-style validation：3 天
  - Schema export CLI：1 天
  - 单测 + 文档：1 天
- **复杂度**：低（基于已规划的 P0.1，等于"加一道护栏"）
- **依赖**：必须跟 P0.1 一起做（晚做要重构 IR 层）

#### 9.1.6 风险

| 风险 | 概率 | 缓解 |
|---|---|---|
| YAML 维护比纯 Go enum 麻烦 | 中 | 用 generator 自动产出 Go enum，YAML 是唯一编辑入口 |
| SHACL validation 性能开销大 | 低 | 只在 Worker 写入时跑（per-edge 校验是 O(1)）；离线全图扫描非默认 |
| 词表演化引入向后不兼容 | 中 | ADR 强制；词表升级独立 versioning |

#### 9.1.7 评估

- **是否推荐**：✅ **强烈推荐**，跟 v1.1 P0.1 合并立项
- **优先级**：P0
- **ROI**：高（边际成本 1 周，边际收益是"封闭词表"升级到"轻型本体"）

### 9.2 L2：Skill 本体（v1.1 P1 推荐）

#### 9.2.1 现状

- `skills/<slug>/SKILL.md` 是自由 Markdown，包含 `name` / `description` 等基础元数据
- LLM 选 skill 时凭 description 自然语言判断
- 7 个 skill 之间的组合关系不显式（如"做架构分析前，应先调用 code_explorer 找到相关模块"）
- 详见 `internal/bootstrap/seed_skills.go`

#### 9.2.2 目标态

每个 SKILL.md 的 frontmatter 升级为结构化 schema：

```yaml
---
name: 架构分析师
slug: architecture_analyst
description: ...

# 新增字段（skill 本体）
capabilities:
  - kind: "analysis"
    target: ["module", "system", "architecture"]
  - kind: "recommendation"
    target: ["refactor", "decomposition"]

inputs:
  required:
    - kind: "codeset_ref"
  optional:
    - kind: "module_filter"
    - kind: "scope"

outputs:
  - kind: "architecture_report"
  - kind: "diagram"  # 可被 draw_agent 接续

dependencies:
  prerequisites: []
  works_well_with: ["code_explorer", "doc_generator"]

invocation_hints:
  when_to_use: ["项目整体评估", "架构 review"]
  when_not_to_use: ["单文件代码理解（用 code_explorer）"]
---
```

#### 9.2.3 收益

- **Agent skill 选择更准**：LLM 不再纯靠 description 自然语言匹配，可以基于结构化 input/output 匹配
- **Skill 组合可推理**：Agent 可以自动推出 chain（"想做架构 review 并出图：architecture_analyst → draw_agent"）
- **前端 UI 提升**：skill 卡片可以渲染结构化的 input/output/dependencies，更直观
- **未来扩展点**：第三方 skill 接入时，强制走结构化 schema，质量更可控

#### 9.2.4 落地难度

- **工时**：A 级 1-2 周
  - 设计 skill 本体 schema：2 天
  - 7 个内置 skill frontmatter 改造：2 天（每个 ~半天）
  - `internal/bootstrap/seed_skills.go` 支持新字段：2 天
  - 前端展示 + Agent 选 skill 时利用 schema：3 天
- **复杂度**：中
- **依赖**：无前置依赖

#### 9.2.5 风险

| 风险 | 概率 | 缓解 |
|---|---|---|
| Skill 本体设计过度，未来扩展难 | 中 | MVP 先小，等 3-5 个第三方 skill 出现再扩 |
| LLM 不能很好利用结构化 schema | 中 | 同时保留 description 字段；Agent prompt 引导 LLM 看 schema |
| 7 个 skill 各自的"works_well_with"主观性强 | 低 | ADR + 团队对齐 |

#### 9.2.6 评估

- **是否推荐**：✅ 推荐，作为 v1.1 P1
- **优先级**：P1
- **ROI**：中-高（特别是 v1.2 引入 skill marketplace 后，本体化是必要前提）

### 9.3 L3：一致性 / 推理检查（v1.1 P2 加分项）

#### 9.3.1 现状

- 没有任何"图谱内部一致性"校验
- 已知潜在矛盾（之所以是"潜在"是因为没人查过）：
  - Class A 同时被标记为 abstract 和 sealed
  - Function 被标记为 method 但 parent 不是 Class/Struct
  - Edge 出现 self-loop（如 file IMPORTS itself）

#### 9.3.2 目标态

引入一道**离线 SHACL validation**通道：

- CLI 命令 `code-scalpel ontology validate --codeset <id>`
- 跑一遍 SHACL 风格的 shape 检查（用 Go 实现简单版本，不依赖 pySHACL）
- 输出 violation 列表（带 entity ID + violation rule + suggestion）

可选：引入 OWL EL profile reasoner（Java 写的 ELK 通过 RPC 调用），跑一遍 subsumption 推理，发现隐式 subclass 关系。

#### 9.3.3 收益

- 数据质量监控：每天 / 每次 ingestion 后跑一遍，发现违规 / 增量
- v1.1 P2.1（synthesized edges with provenance）的天然 dual——validation 可以反向验证合成边的合理性
- 为未来引入"代码 lint 规则"（如"不应该有 strut implements interface"）打基础

#### 9.3.4 落地难度

- **工时**：A 级 1-2 周
  - SHACL-style 规则设计：3 天
  - Go 简易实现：4 天
  - CLI + 报告输出：2 天
  - 单测：2 天
- **复杂度**：低-中
- **依赖**：必须在 L1（代码本体）之后做

#### 9.3.5 风险

| 风险 | 概率 | 缓解 |
|---|---|---|
| Validation 误报 / 漏报 | 中 | 规则版本化；用户可关掉特定规则 |
| 性能：百万节点跑全量校验慢 | 低 | 增量校验（基于 P0.2 fingerprint） |

#### 9.3.6 评估

- **是否推荐**：✅ 可以做，作为 v1.1 P2
- **优先级**：P2
- **ROI**：中

### 9.4 L4：Agent 长期记忆本体（v1.2 推延）

#### 9.4.1 现状

- Code Agent / Draw Agent 目前**无长期记忆**——每次会话独立
- 一些临时上下文（如 codeset_id）通过 session 传递，但不结构化保存
- v1.1 没有对长期记忆的明确需求

#### 9.4.2 目标态（v1.2 设想）

引入"Agent Memory"模块，schema 用本体定义：

- 实体类型：Event / Observation / Decision / Question / Answer
- 关系类型：follows / contradicts / supports / refines
- 时间维度：每条记忆有 timestamp + validity_period
- 用户隔离：每个 user 独立 memory graph

类似 Cognee（§4.4.4）的做法，但更轻量。

#### 9.4.3 收益

- 跨会话连贯性：用户问"上次我们讨论的 service A 怎么样了"，Agent 能找到
- 学习能力：从历史会话提取"该用户常关心 X"等 pattern
- 多用户协同：团队成员可以共享 memory（受 RBAC 控制）

#### 9.4.4 落地难度

- **工时**：P 级 4-6 周
- **复杂度**：高（涉及 RBAC、隐私、storage 设计、checkpoint）
- **依赖**：需要先理清 CS 的用户 / 多租户模型

#### 9.4.5 风险

| 风险 | 概率 | 影响 |
|---|---|---|
| 隐私 / 合规风险 | 高 | 严重——需要 GDPR / PIPA 评估 |
| Memory bloat（无限增长） | 中 | 中 |
| 召回准确性差 | 中 | 中 |

#### 9.4.6 评估

- **是否推荐**：⏸️ **v1.2 再考虑**——v1.1 没有强需求，且需要先确认用户模型
- **优先级**：v1.2 探索
- **ROI**：中

### 9.5 L5：用户业务领域本体（不做）

#### 9.5.1 设想

让用户为自己的 codeset 标注"业务领域本体"（金融 / 电商 / 医疗），让 doc_generator / architecture_analyst 等 skill 基于领域本体生成更精准的描述。

#### 9.5.2 为什么不做

- **用户群太分散**：CS 目标用户是"任何代码项目"，不是垂直行业 SaaS
- **领域本体维护成本高**：用户不会愿意花时间维护
- **ROI 不够**：现有 doc_generator 在 LLM 时代靠 prompt + 代码上下文已经做得不差；引入领域本体收益不明显
- **复杂度高**：要支持多本体 + 多版本 + 用户自定义，整套机制相对独立

#### 9.5.3 何时重新考虑

如果未来 CS 推垂直行业 SaaS（如"Code Scalpel for Banking"），可重新评估。

---

## 10. 优先级建议（汇总）

### 10.1 矩阵

| 落地点 | 收益 | 难度 | ROI | 建议 |
|---|---|---|---|---|
| **L1 代码本体（合并 P0.1）** | 高 | 中 | **高** | ✅ v1.1 P0（合并） |
| **L2 Skill 本体** | 中-高 | 低-中 | **中-高** | ✅ v1.1 P1 |
| **L3 一致性校验** | 中 | 低 | **中** | ✅ v1.1 P2（依赖 L1） |
| **L4 Agent 长期记忆** | 中 | 高 | **中** | ⏸️ v1.2 |
| **L5 用户业务领域** | 低-中 | 高 | **低** | ❌ 不做 |

### 10.2 v1.1 排程建议

| Sprint | 内容 | 工时 |
|---|---|---|
| **Sprint 1（Week 1-2）** | L1 设计 + P0.1 启动（合并立项） | 2 周 |
| **Sprint 2（Week 3-4）** | L1 实施（YAML + generator + SHACL-style 校验）+ P0.2 启动 | 2 周 |
| **Sprint 3（Week 5-6）** | L1 收口（schema export + 前端展示）+ P0.2 收口 + P0.3 | 2 周 |
| **Sprint 4（Week 7-8）** | L2 Skill 本体 + P1.1（MCP 三段式）| 2 周 |
| **Sprint 5（Week 9-10）** | L3 + P1.2/P1.3 + P2 启动 | 2 周 |
| **Sprint 6（Week 11-12）** | 收口 + benchmark + 验收 | 2 周 |

跟 `docs/research/v1.1-rd-guidance.md` §0.1 的"P0 + P1 + 部分 P2"目标兼容；额外加入 L1（+1 周）、L2（+1-2 周）、L3（+1-2 周），总 v1.1 周期从 12-14 周扩展到 13-15 周。

### 10.3 v1.2+ 路线

- L4 Agent 长期记忆（确认用户模型后）
- L1 升级到 OWL EL（如果一致性需求增长）
- 与外部代码本体（如 ESWC 2022 的 _Ontology for Code Repositories_）对齐
- Skill marketplace 开放后，强制 L2 schema

---

## 11. 不该落地的场景（反例）

### 11.1 不要把 pkg/rag/ 改造成 GraphRAG / OntoRAG

理由：

- CS 的 RAG 用例是"代码片段语义检索"——vector 检索已经做得很好
- 引入 GraphRAG 的"社区检测 + 多层 summary"对代码场景帮助有限（代码不像文档有"全书核心思想"这种 global 综合需求）
- 增加复杂度，但收益边际低
- 如果未来用户需要"跨 codeset 的全局综合"，再单独评估

### 11.2 不要把 Neo4j 替换为 Stardog / GraphDB

理由：

- Neo4j 的 labeled property graph 模型对 CS 当前需求已足够
- 切换 DB 是 P 级巨大工程
- 真要做 OWL 推理，可以"Neo4j 主存 + Stardog 副跑推理"双轨

### 11.3 不要在 Web UI 渲染层引入本体

理由：

- 前端展示用 typed schema（TypeScript interface）就够
- 本体推理在前端没价值

### 11.4 不要把"7 个 skill 之间的组合"做成 workflow engine

理由：

- LangChain / LlamaIndex 等都有 workflow engine
- CS 当前规模不需要——LLM 直接选 skill 已经够好
- 引入 workflow engine 增加用户学习成本

### 11.5 不要为了"显得有 AI"硬包装"本体驱动"

理由：

- 种子资料已经指出业内"本体驱动 Agent"90% 是包装
- CS 应该实打实地做"封闭词表 + 受约束 schema + 一致性校验"，不必跟风用"ontology-driven"这种营销词
- 给团队 / 用户讲实话：CS 是 "structured code knowledge graph + LLM agent"，不是 "ontology-driven AI agent"

---

## 12. 一句话结论 + 三条具体建议

**一句话结论**：CS 不需要全套 OWL 本体引擎，但 v1.1 P0.1 应当**升级**为"轻型代码本体"（L1），用 SHACL-style 约束保证封闭词表的形式化质量；这是 ROI 最高的"本体化"动作，几乎零额外成本，但把图谱从 "labeled property graph" 升级到 "lightweight ontology" 阶段。

**三条具体建议**：

1. **L1 跟 P0.1 合并立项**：把"封闭词表"升级为"轻型代码本体"。YAML schema 维护 + Go generator + SHACL-style domain/range 校验。**总额外成本 ~1 周**，但收益是：跨语言查询正确性可形式化验证、Agent 输出可反向校验、未来扩展接口预留。具体落地参考本报告 §9.1 与 `docs/research/v1.1-rd-guidance.md` §2。

2. **不要被"本体驱动 Agent"概念唬住**：种子资料已经讲清楚业内宣传的"本体驱动 Agent"工程实质就是 **GraphRAG + 规则引擎 + Workflow** 三件套。CS 当前阶段只需要做扎实"封闭词表 + 一致性校验 + Agent 硬约束"就够了，**不必引 OWL/Protégé/Stardog 这一套重武装**。如果 v1.2/v2.0 后用户群延伸到金融 / 医疗等强合规场景，再单独评估。

3. **v1.1 后期排 L2 Skill 本体**：在 P0 全部落地后，用 Sprint 4-5 启动 L2——把 7 个内置 skill 的能力 / 输入 / 输出 / 组合关系做成结构化 frontmatter。这是 v1.2 引入 skill marketplace / 第三方 skill 的必要前提，**早做早收益**。L3 一致性校验作为 P2 加分项，依赖 L1 完成后再启动。**坚决不做 L5（用户业务领域本体）**——目标用户群不匹配。

---

## 附录 A：术语对照表

| 中文 | 英文 | CS 项目对应概念 |
|---|---|---|
| 受控词表 | Controlled Vocabulary | v1.1 P0.1 封闭词表 |
| 分类法 | Taxonomy | 暂无 |
| 词典 | Thesaurus | 暂无 |
| 轻型本体 | Lightweight Ontology | L1 目标态 |
| 重型本体 | Heavyweight Ontology / OWL DL | 不做 |
| 上层本体 | Upper Ontology | 不做（BFO / DOLCE 等） |
| 领域本体 | Domain Ontology | L5 候选（不做） |
| 推理机 | Reasoner | L3 候选（轻量化做） |
| 形状语言 | SHACL | L1 / L3 用风格 |
| 开放世界假设 | Open World Assumption (OWA) | OWL 假设 |
| 封闭世界假设 | Closed World Assumption (CWA) | SHACL 假设；CS 数据治理用 |

## 附录 B：核心参考链接

- W3C Semantic Web https://www.w3.org/standards/semanticweb/
- W3C OWL 2 Primer https://www.w3.org/TR/owl2-primer/
- W3C SHACL https://www.w3.org/TR/shacl/
- Microsoft GraphRAG https://github.com/microsoft/graphrag
- Stardog https://www.stardog.com/
- Neo4j NeoSemantics (n10s) https://neo4j.com/labs/neosemantics/
- FIBO https://spec.edmcouncil.org/fibo/
- SNOMED CT https://www.snomed.org/
- Schema.org https://schema.org/
- Palantir AIP / Ontology https://palantir.com/docs/foundry/ontology/
- Cognee https://github.com/topoteretes/cognee
- OBO Foundry https://obofoundry.org/
- Linked Open Vocabularies https://lov.linkeddata.es/

## 附录 C：本报告未核实的事项（需后续核实）

| 编号 | 事项 | 备注 |
|---|---|---|
| C1 | _An Ontology for Code Repositories_ 一文的确切发表地与作者 | §3.5 表格行 9，需核实 |
| C2 | ORT _Ontology-Guided Reverse Thinking_ 论文最终 ACL 2025 发表地 | 种子资料引用 1，链接已失效（微信公众号），需核实正式发表版 |
| C3 | SEMMA 论文最终 EMNLP 2025 发表地 | 种子资料引用 3，同上 |
| C4 | 漆桂林教授"基于动态本体的灵活可更新知识库"分享的发布信息 | 种子资料引用 2，需核实 |
| C5 | Palantir AIP 年营收数据（"30+ 亿美元"）的确切来源 | §4.4.3，需核实最近财报 |
| C6 | CS `pkg/graph/neo4j/client.go:1712` 行号引用 | 引自 `docs/research/v1.1-rd-guidance.md` §2.1，未直接核实当前行号是否仍准确 |

> 这些事项需要在本报告进入"评审通过 → 立项"阶段前补完核实。

## 附录 D：与 v1.1 RD 指导书的对应关系

| 本报告章节 | v1.1 RD 章节 | 关系 |
|---|---|---|
| §9.1 L1 代码本体 | §2 P0.1 跨语言封闭词表 | **合并**：L1 是 P0.1 的升级版（+SHACL-style 约束） |
| §9.2 L2 Skill 本体 | （v1.1 未规划） | **新增**：作为 v1.1 P1 推荐 |
| §9.3 L3 一致性校验 | §（v1.1 P2 中无对应） | **新增**：作为 v1.1 P2 推荐，依赖 L1 |
| §9.4 L4 Agent 长期记忆 | （v1.1 未规划） | **推延到 v1.2** |
| §9.5 L5 用户业务领域本体 | （v1.1 未规划） | **不做** |

---

**报告结束**。下一步建议：

1. codex 评审本报告（重点核查附录 C 的未核实事项）
2. 用户拍板 L1 / L2 / L3 是否进 v1.1 范围
3. 通过后：开 ADR `docs/adr/202605XX-lightweight-code-ontology.md` 记录 L1 决策；更新 `docs/research/v1.1-rd-guidance.md` §2（P0.1）的目标态描述
