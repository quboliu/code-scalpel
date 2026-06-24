# 静态分析工具调研 v3 — 最终版

> **本文档替代 `03-research-v2.md`**。
> v3 整合了 codex v2 review (`05-codex-review-v2.md`) 的所有事实纠错 + 新工具补充。
> v1 / v2 保留作历史。

## 整合摘要

| 类别 | 来源 | 修订内容 |
|---|---|---|
| 事实精确度 | codex v2 R2 | Joern 版本号 / SootUp Java 21 范围 / ra_ap_* 稳定度 / pyright library mode 等 |
| 工具补充 | codex v2 R5 | Glean / Kythe / Stack Graphs / Doop / Snyk Code / SonarCloud |
| 架构推荐 | codex v2 R3 | "B 全量" → "B-core"（Java/Rust 先做，C++/Py/TS 并行 POC） |
| Sprint 时间表 | codex v2 R4 | C++ compile_commands.json 阻塞 + contract fixture 提前 |

---

## 1. v2 事实纠错（整合到正文）

| v2 陈述 | v3 修订 | 来源 |
|---|---|---|
| Joern v4.0.548 (2026-05-27) | Joern v4 系列 latest commit-level（具体版本 v4.0.536/538 附近，**pin 前需查最新 release tag**） | codex R2 |
| SootUp "full Java 21 全特性支持" | 缩写为："SootUp v2.0.0 (2025-02) 支持 Java 21 **bytecode → Jimple/CFG/callgraph/IFDS**；lambda/record/sealed/virtual threads 等具体特性**需 spike 验证**" | codex R2 |
| ra_ap_hir / ra_ap_ide | "最新 ra_ap_hir/ide **0.0.334**，**周更**，不能视为稳定 API，必须 **pin 版本 + vendor 或本地维护**" | codex R2（docs.rs 验证） |
| pyright "library mode" | "**未验证**，公开文档只说 CLI + LSP，需要 spike 验证是否能 require/import 调用" | codex R2 |
| WALA Java 21 | "WALA v1.7.2 README 写 Java 17+，**Java 21 语义级支持未验证**，spike 必要" | codex R2 |
| JDT public CFG API | "**未验证**有稳定公开 API；社区推荐走 `org.eclipse.jdt.core.dom.flow` 但非 stable" | codex R2 |
| swc 10-100x mypy | "**未验证 benchmark**，仅是社区印象；确认不做完整类型检查" | codex R2 |
| tree-sitter "1ms/file" | "**未实测**，仅是常识印象" | codex R1 |

---

## 2. 新增工具评估（codex R5 补充）

### 2.1 Glean (Meta) ★★★★ — IR/数据模型最贴 Code Scalpel

| 维度 | 评估 |
|---|---|
| 定位 | "**facts about source code**" 系统，集成 + 查询 |
| 支持语言 | 原生 C/C++/Hack/Haskell/JS/Flow/Python；**通过 SCIP/LSIF 适配 Rust/Go/TypeScript/Java/Python/Dotnet** |
| 查询接口 | **Angle DSL**（Datalog-like） |
| 输出 | facts schema，可序列化 |
| license | **BSD** |
| 现状 | **No releases published**（Meta 内部 production 用，未打包发布） |
| 适配 Code Scalpel | **★★★★** —— schema 设计思路（"代码即事实"）**非常贴本项目方向**，可作 IR proto 设计参考；但本身不便直接用（无 release） |
| **风险** | 没有 versioned release，依赖 Git HEAD；Meta 是否长期开源不可知 |

**关键洞察**：Glean 的 Angle 查询 + facts schema 与我们 ADR-0004 词表是**同类思路**。深入研读 Glean schema 可以反过来打磨我们的 ADR。

来源：[Glean GitHub](https://github.com/facebookincubator/Glean)

### 2.2 Kythe (Google) ★★★ — 语言无关索引框架

| 维度 | 评估 |
|---|---|
| 定位 | "可插拔的、(主要)语言无关的生态系统" |
| 支持语言 | **核心 indexer：C++ + Java**；**extractor：javac / Maven / CMake / Go / Bazel** |
| Schema | VName + entries + edges（cross-reference / 类型 / 调用）—— 详细 schema 见 kythe.io |
| 输出 | protobuf entries 流 |
| license | Apache-2.0（推测，需查 LICENSE 文件） |
| 现状 | Google 内部用，**外部社区维护偏冷淡** |
| 适配 Code Scalpel | **★★★** —— 多语言比 Glean 全（Bazel 集成），但只覆盖 C++/Java/Go 真正完整；TS/Py/Rust 不行 |

**关键洞察**：Kythe 的 schema 设计（VName 编码 corpus/path/language/signature）比我们 IR proto 更细，可参考。

来源：[Kythe 官网](https://kythe.io)（首页内容浅，需深入 docs）

### 2.3 Stack Graphs (GitHub) ★★ — **已归档** ⚠️

| 维度 | 评估 |
|---|---|
| 定位 | tree-sitter 的语义补强 / scope graph + name resolution |
| 解决问题 | 跨文件 symbol 引用 / namespace 解析 |
| 支持语言 | tree-sitter-stack-graphs-{java,python,...}（具体覆盖未查证） |
| 最近 release | tree-sitter-stack-graphs-v0.10.0 (2024-12-13) |
| **现状** | ⚠️ **2025-09-09 GitHub 归档（archived），不再维护** |
| license | Apache-2.0 / MIT 双 |
| 适配 Code Scalpel | **★★** —— 思路对（可能解决 tree-sitter CALLS 同名歧义），**但归档后不能依赖** |

**关键警示**：codex v2 review 推荐看这个，但 archived 状态对 production 决策是 red flag。**不建议** 作为主线方案。

来源：[stack-graphs GitHub](https://github.com/github/stack-graphs)

### 2.4 Doop / Petablox / Qilin（Java pointer analysis）★★★ research-only

| 维度 | 评估 |
|---|---|
| 定位 | Java pointer analysis（Datalog 实现） |
| 算法精度 | 学术前沿（context-sensitive / object-sensitive / type-sensitive） |
| 适用场景 | 安全 / IFDS / 精细 callgraph |
| 适配 Code Scalpel | **★★★** —— 学术参考，algorithm 选择可影响我们 callgraph emit；本身不易工程集成 |

不进 main candidate，作 W4-W6 Java callgraph 算法选择阶段的参考。

### 2.5 Snyk Code / SonarCloud（商业 free tier）★ 偏 SAST

- 偏 vulnerability scanner，不暴露图谱原料
- license 限制：free tier 限 OSS / 限项目数
- 适配 Code Scalpel **★**，不入主候选

---

## 3. 各语言主选（v3 最终）

| 语言 | 主选工具 | worker 进程 | 信息层次 | 备注 |
|---|---|---|---|---|
| **Go** | go/types + go/ssa + go/callgraph | Go binary（已 land） | AST+types+SSA+callgraph | 19 类边 ✓ |
| **Java** | **SootUp** (v2.0.0, LGPL-2.1, Jimple/CFG/callgraph/IFDS) | JVM 进程 | AST+Jimple+CFG+callgraph+IFDS dataflow | ⚠️ Java 21 全特性需 W1 spike 验证 |
| **Rust** | **ra_ap_\* crates** （pin 0.0.334，**vendor 必要**） | Rust binary | AST+HIR+types | ⚠️ 0.0.x 周更，API 不稳，需要 fork/vendor 策略 |
| **C/C++** | **libtooling** (Clang C++) | C++ binary | AST+types+CFG | ⚠️ **依赖 `compile_commands.json`**，对没有 build system 的 fixture 阻塞 |
| **Python** | **pyright** + tree-sitter-python | Python/Node 进程 | AST+types | ⚠️ pyright library mode 未验证，可能要 subprocess |
| **TypeScript** | **TypeScript Compiler API** (npm `typescript`) | Node.js 进程 | AST+types | 需基于 AST+TypeChecker **自建 callgraph**（无内置 API） |

**横切候选**（多语言一刀切方案，作 W1 benchmark 决定是否采用）：
- **Joern** (Apache-2.0, JDK 21, neo4jcsv export 直接 import Neo4j) —— 覆盖 C/C++/Java/Kotlin/JS/Py，不含 Rust/Go/TS

**不进 main candidate**：
- **CodeQL** —— license 阻塞私有代码（需 GHAS）
- **Stack Graphs** —— 已 archived
- **Glean** —— 无 official release
- **Kythe** —— 维护偏冷淡 + 多语言不全
- **WALA** —— SootUp 更现代化（API + 文档），WALA 作 SootUp 不行时的后备

---

## 4. v3 架构推荐（替代 v2 §12）

### 4.1 双层架构（同 v2，不变）

server (Go) + IR proto 契约 + per-language worker

### 4.2 三种 worker 策略（v3 评估）

| 策略 | 描述 | v3 评估 |
|---|---|---|
| A: 现状 | 单一 Go worker + LSP subprocess | **保留作 fallback** |
| B-full: 全 polyglot | 6 语言独立原生 worker | ⚠️ **codex R3 反对全量一口气**：7-9 镜像 / 5-7 GB / CI 30-45min |
| **B-core (推荐)** | **Java + Rust 先做原生 worker；C++/Py/TS 并行 POC**；Joern 提前 benchmark | ✅ |
| C: Joern 一刀切 | Joern 一个进程跑 C/C++/Java/Kotlin/JS/Py | **仅当 W1 benchmark 显示工作量小才走** |

### 4.3 v3 sprint 路线（codex R4 修订）

| Week | 主线 | 并行 POC | benchmark/eval | 关键变化 vs v2 |
|---|---|---|---|---|
| **W1** | **SootUp Java POC**（spring-core 出 ≥10 类边 + contract fixture） | — | **Joern multi-lang benchmark** + **Glean schema 调研** | 提前 Joern + Glean |
| W2 | SootUp 接 Neo4j 写 + lambda/record/sealed/virtual threads spike | — | Joern → ADR-0004 mapping spike | SootUp Java 21 spike 显式立项 |
| **W3** | **Rust ra_ap_\* POC**（pin + vendor 0.0.334） | **C++ libtooling spike**（先解决 `compile_commands.json` 工具链） | — | C++ 提前到 W3 因为 compile_commands.json 是大依赖 |
| W4 | Rust worker contract fixture + Neo4j 写 | C++ worker contract fixture | — | |
| W5 | — | **Python pyright + TS Compiler API 并行 POC**（pyright 看能否 library mode；TS 自建 callgraph spike） | — | Py/TS 并行 |
| W6 | — | Python/TS contract fixture + Neo4j 写 | — | |
| W7 | 端到端跨语言 fixture 验证 | | | |
| W8 | docs + ADR-0004 v1.2 词表扩展（基于实测 emit） | | | |

**每个 worker 落地必须立刻接 contract fixture**，不等 W9（codex R4）。

### 4.4 风险与回滚（codex R3/R4 整合）

| 风险 | 应对 |
|---|---|
| SootUp Java 21 spike 失败（W2 不通） | 回 v1.2.1 jdt.ls LSP + tree-sitter Java fallback |
| ra_ap_* API break | pin + vendor，最坏 fork |
| C++ compile_commands.json 缺失 | 用 `bear` / `scan-build` / cmake 自动产；项目级 fallback：CMake-only 才能分析 |
| pyright library mode 不可用 | subprocess + IPC（性能损失但功能保留） |
| TS Compiler API 自建 callgraph 工作量大 | 退到 ts-morph wrapper，再退到 AST-only |
| **Joern W1 benchmark 显示 CPG → ADR mapping 极小** | **跳过 B-core W3-W6 自建 worker，走方案 C** |
| polyglot 维护成本失控 | 缩减到 Go + Java（B-core 最小集），其它 v1.4 再说 |

---

## 5. v3 一行结论

**polyglot worker B-core 是主线**（Java SootUp + Rust ra_ap_* 先做，C++/Py/TS POC 并行），**Joern 在 W1 同步 benchmark**，**CodeQL/Stack Graphs/Glean/Kythe 不进 main candidate**（license / archived / no release / 维护薄）。

---

## 6. 待执行（与 codex review 一致的下一步）

1. **W1 启动**：派 codex 双模型并行写 SootUp Java POC + Joern benchmark 脚本（同时进行）
2. **W1 同步**：Claude 读 Glean Angle schema + Kythe VName 设计，反哺 ADR-0004 词表设计
3. **W2 收口**：SootUp Java 21 全特性 spike 报告（lambda / record / sealed / virtual threads）
4. **W3 启动**：Rust ra_ap_* POC + C++ libtooling 工具链 spike
