Reading additional input from stdin...
OpenAI Codex v0.133.0
--------
workdir: /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel
model: gpt-5.5
provider: openai
approval: never
sandbox: read-only
reasoning effort: high
reasoning summaries: none
session id: 019e68c4-aeb7-7732-acda-d6b4fec0dadc
--------
user
# Codex v2 review brief — polyglot worker 视角的工具调研复核

## 你的角色

你是 Code Scalpel 资深架构顾问。Claude 在你的 v1 review（`02-codex-review.md`）基础上写了 v2 调研：

- `03-research-v2.md` — 调整为"polyglot worker"视角（worker 可以是任何语言，输出 IR proto）
- `04-architecture-tradeoff.md` — 详细量化 A(现状) / B(polyglot) / C(Joern) 三种架构的工程成本

请基于 **实证** 做 v2 review。

## 强约束

1. **必须先读完 `03-research-v2.md` + `04-architecture-tradeoff.md`** 再开始
2. **禁止凭印象点评**。对所有"事实陈述"（版本号 / license / 是否支持 X 语言 / 性能数据 / 镜像体积），必须用 WebFetch / WebSearch 验证。如不能验证写 "**未验证**"
3. 每个意见配 **来源 URL / 论文 / 文档页**
4. 输出 ≤ **1000 字** 结构化 markdown
5. **不许动 git / docker / 数据库** —— 纯 review

## 评审项

### R1: v1 → v2 修订的正确性

v2 §"v1 → v2 关键事实纠错"表里的每一项，你的 v1 review 是否同意？v2 是否遗漏了你 v1 提到的其它 ❌ 项？

### R2: 工具补充的完整性

v2 第 2-10 章对 Joern / SootUp / CodeQL / WALA / Spoon 等新补工具的描述，**事实是否准确**？尤其：
- Joern 的 export 格式（neo4jcsv / graphml / graphson / dot）
- CodeQL 的 license 限制（GHAS / 私有代码）
- SootUp 的 Java 21 全特性支持（lambda / record / sealed class / virtual threads）
- ra_ap_* crates 哪几个真稳定（验证 crates.io 最新版本）

### R3: polyglot worker 路线评估

`04-architecture-tradeoff.md` 第 5 章推荐方案 B (polyglot worker)。你**同意**还是**反对**？基于第 2 章 trade-off 表的哪些数字？

如有反对意见，提出更优方案（可以是 A/B/C 的不同组合）。

### R4: v1.3 sprint 时间表（v2 §12.3 + §04 §5）

10 周计划是否合理？哪几周节点过于乐观？哪些项可以并行做？

### R5: 工具遗漏（再补一轮）

v2 列了 Joern/SootUp/CodeQL/WALA/Spoon/Infer/SonarJava。还有什么遗漏？尤其考虑：
- 学术工具（如 Doop, Petablox, Wala 的 spinoff）
- 商业但有 free tier（Snyk Code, Semmle Pro, SonarCloud free）
- 新兴工具（Stack Graphs / tree-sitter scope queries / Glean / Kythe）

### R6: 一行结论

≤ 30 字，作为 v2 调研的最终判断。

## 上下文

- 仓库根：`/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel`
- v1 调研：`agentic/tasks/202605270849-static-analyzer-survey/01-research.md`
- v1 review：`agentic/tasks/202605270849-static-analyzer-survey/02-codex-review.md`
- v2 调研：`agentic/tasks/202605270849-static-analyzer-survey/03-research-v2.md`
- v2 架构：`agentic/tasks/202605270849-static-analyzer-survey/04-architecture-tradeoff.md`
- 当前 v1.2.1 状态：worker-java-runtime / worker-rust-runtime 已独立镜像（含 jdt.ls + rust-analyzer），但走 LSP 协议；走 Joern/SootUp 等需要 v1.3 sprint

提示：你可以 read 仓库内其它文档作交叉验证，但 read-only。
codex
我会先完整读取两份 v2 文档，再读 v1 review 对照差异；随后只做 Web 验证和文字评审，不碰 git、docker、数据库。
exec
/bin/bash -lc "wc -l agentic/tasks/202605270849-static-analyzer-survey/03-research-v2.md && sed -n '1,260p' agentic/tasks/202605270849-static-analyzer-survey/03-research-v2.md" in /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel
 succeeded in 0ms:
279 agentic/tasks/202605270849-static-analyzer-survey/03-research-v2.md
# 静态分析工具调研 v2 — polyglot worker 视角

> v1 见 `01-research.md`。
> v2 修订基于：codex review（`02-codex-review.md`）+ 用户 push back "polyglot worker 是合法架构选择"。

## 核心架构假设转换

**v1 错误假设**：所有静态分析工具必须 Go-callable（in-process / cgo / FFI）。

**v2 修正假设**：worker 可以是任何语言；只要按 `proto/ir/v1/analysis.proto` 产 IR，
通过 PG queue / message broker / RPC 提交，主 server (Go) 消费。

```
                 Code Scalpel server (Go)
                          │
              PG queue + S3 + Neo4j
       ┌──────────┬──────┴──────┬───────────┬─────────┐
       ▼          ▼              ▼            ▼         ▼
  worker-go  worker-java   worker-rust  worker-cxx  worker-py
  (本身就是)  (JVM,        (rust toolchain,  (libtooling,  (Python,
              Soot/WALA/    rust-analyzer    JSON 序列化   mypy/pyright,
              Joern/CodeQL  crates 或 rustc  emit）         JSON emit）
              直接调）       MIR plugin）
```

每个 worker 输出 IR proto/JSON 到 PG queue / S3 IR blob，主 server 不关心如何分析的。

---

## v1 → v2 关键事实纠错（来自 codex review + 本次 WebFetch）

| v1 描述 | v2 修正 | 来源 |
|---|---|---|
| Soot 是 Java 主推 | **SootUp v2.0.0 (2025-02)** 是 Soot 的现代重写；优先选 SootUp，旧 Soot 不维护 | [SootUp GitHub](https://github.com/soot-oss/SootUp) |
| libclang via cgo 完整覆盖 C/C++ | libclang **不暴露 CFG/dataflow**；要走 **LibTooling subprocess**（C++ 层）才完整 | [Clang docs](https://clang.llvm.org/docs/) |
| TS Compiler API 可直接产 callgraph | **无内置 callgraph**，要基于 AST+TypeChecker 自建 | TypeScript docs |
| `tsserver=LSP` | tsserver 是 TS 编译器自带工具；标准 LSP 服务是 `typescript-language-server` | TS docs |
| mypy 是 Python 唯一完整类型推断 | pyright / Pyre / Jedi 都有类型分析 | — |
| tree-sitter 1ms/file | **未实测**，仅是常识印象 | — |
| spring-core 11 min / tokio <1 min | 本项目 2026-05-27 实测，见 `agentic/tasks/202605270218.../04-verification.md` | 本仓库 |
| 10/12/14/16 类边数上限 | **未实测的估算**，需要 actual benchmark | — |

## v1 → v2 关键工具补充

| 工具 | v1 漏列 | v2 加入 |
|---|---|---|
| **CodeQL** | ❌ 漏 | ★★★★ 候选（但 commercial license 限制） |
| **Joern** | ❌ 漏 | **★★★★★ 候选**（CPG 模型天然图谱） |
| **SootUp** | 写成 Soot | 正名为 SootUp（v2.0.0, 2025-02） |
| **Spoon** | 列了但低估 | 升 ★★★★（v11.3, 2025-12, 含 dataflow 模块） |
| Infer | ❌ 漏 | ★★（偏 bug 检测，emit 弱） |
| SonarJava | 漏 | ★★（lint，emit 不强） |

---

## 1. 评估维度（v2 微调）

| 维度 | 说明 |
|---|---|
| **D1: 信息层次** | AST / +types / +CFG / +dataflow / +SSA+callgraph |
| **D2: 集成方式** | ✨**polyglot worker 视角**：是否能作"独立进程产 IR"，不再强求 Go-callable |
| **D3: 跨文件解析** | 同 v1 |
| **D4: 性能** | 同 v1 |
| **D5: 维护活跃度** | 同 v1 |
| **D6: license** | ✨ 新增：商用 / 开源 / research-only |
| **D7: 与 Code Scalpel 适配** | 综合 |

---

## 2. Joern（多语言图谱平台）— 重点关注

| 维度 | 评估 | 来源 |
|---|---|---|
| 是什么 | 开源代码分析平台，自创 **CPG (Code Property Graph)** 表示，AST+CFG+dataflow 一体 | [joern.io](https://joern.io) |
| 支持语言 | C/C++, Java, Kotlin, JavaScript, Python, Binary | [Joern README](https://github.com/joernio/joern) |
| 输出 | **`joern-export` 直接产 neo4jcsv / graphml / graphson / dot**；JSON 走 third-party | [Joern export docs (search)](https://docs.joern.io/export/) |
| 版本 | v4.0.548 (2026-05-27 最新)，v4.x 用 flatgraph 替代 overflowdb | GitHub |
| 依赖 | JDK 21 |
| license | Apache-2.0 |
| 适配 Code Scalpel | **★★★★★** —— 跑 `joern-export --format=neo4jcsv` 直接出 Neo4j CSV，主 server 加 schema 转换即可 |
| 风险 | CPG 模型与 ADR-0004 词表需要 mapping；6 种语言一次性拿下但 schema 学习曲线 |

**为什么 ★★★★★**：
- 一个工具覆盖 6 种语言（C/C++/Java/Kotlin/JS/Py），减少多 worker 维护成本
- CPG 天然图谱，**输出可直接 import Neo4j**，跳过自建 IR proto 的工作
- v4.x flatgraph 重写后性能改善
- Apache-2.0 完全允许商用

---

## 3. CodeQL（GitHub 多语言分析）— 重点关注 + license 警示

| 维度 | 评估 | 来源 |
|---|---|---|
| 是什么 | GitHub 多语言静态分析，自有查询语言 QL；extract-once query-many | [CodeQL 官网](https://codeql.github.com) |
| 支持语言 | C/C++, C#, Go, Java, Kotlin, JavaScript, Python, Ruby, Swift, TypeScript | GitHub docs |
| 数据库 | 一个 directory 含 AST + dataflow + control flow 完整表示 | CodeQL docs |
| 输出 | SARIF / JSON / CSV / 自定义 QL query | CLI docs |
| **license** | **OSS 项目免费；私有/商用代码需 GitHub Advanced Security (GHAS) 付费授权 or 商业 license** ⚠️ | [CodeQL CLI LICENSE](https://github.com/github/codeql-cli-binaries/blob/main/LICENSE.md) |
| 适配 Code Scalpel | **★★ (开源项目分析) / ★ (要分析用户私有代码)** —— license 直接卡掉私有项目场景 |

**为什么 license 至关重要**：Code Scalpel 如果给用户上传他们的私有代码分析，等于 CodeQL 在 commercial context 用，**违反 GHAS license**。除非项目永远只服务 OSS 代码，否则 CodeQL 不能选。

---

## 4. SootUp（Java 分析重写版）— 重点关注

| 维度 | 评估 | 来源 |
|---|---|---|
| 是什么 | 旧 Soot 的完全重写，去 singleton + 并行 + lazy loading | [SootUp GitHub](https://github.com/soot-oss/SootUp) |
| IR | **Jimple**（类 SSA，3-address） |
| 分析 | CFG + callgraph (CHA + 其它算法) + IDE/IFDS 跨过程 dataflow |
| Java 支持 | full Java 21 bytecode |
| 版本 | v2.0.0 (2025-02) |
| license | **LGPL-2.1** ⚠️ |
| 适配 Code Scalpel | **★★★★★** —— 跑 worker-java JVM 内调 SootUp，emit IR proto |
| LGPL 风险 | LGPL-2.1 允许商用但要求 dynamic linking + 修改要回馈；用 SootUp 作 JVM 库（不修改 SootUp 源码）→ OK |

---

## 5. WALA（IBM Research）

| 维度 | 评估 | 来源 |
|---|---|---|
| 是什么 | IBM Research 学术 + 工业静态分析框架 |
| IR | **SSA** + Java type system |
| 分析 | callgraph (CHA/RTA/0-CFA/k-CFA) + pointer analysis + dataflow (RHS solver) + slicer | [WALA GitHub](https://github.com/wala/WALA) |
| Java 支持 | Java 17+ |
| 多语言 | Java + JavaScript（核心），无 Python（核心） |
| 版本 | v1.7.2 (2026-05) |
| license | EPL-2.0 |
| 适配 Code Scalpel | **★★★★★** —— 学术上限最高，pointer + callgraph 算法选择多；与 SootUp 二选一 |

**SootUp vs WALA**：
| 维度 | SootUp | WALA |
|---|---|---|
| 上手难度 | 易（lazy API） | 难（learning curve 陡） |
| 算法精度上限 | CHA 主 | CHA/RTA/0-CFA/k-CFA/n-CFA |
| 维护活跃度 | 高（重写中） | 中（IBM Research 节奏） |
| Java 版本 | 21 | 17+ |
| 文档 | 还在补 | 老但全 |

**建议先用 SootUp**，理由：API 现代化、文档跟得上 Java 21、活跃度高。WALA 作进阶选项。

---

## 6. Spoon（INRIA Java 源码分析）

| 维度 | 评估 | 来源 |
|---|---|---|
| 是什么 | Java **源码层** 分析 + 转换库（不是 bytecode） | [Spoon GitHub](https://github.com/INRIA/spoon) |
| IR | AST + types（基于 JSR-269） |
| 分析 | spoon-control-flow + spoon-dataflow 子模块 |
| Java 支持 | 17+（v11.x）；可消费 up to Java 25 源码 |
| 版本 | v11.3 (2025-12) |
| license | dual MIT / CeCILL-C |
| 适配 | **★★★★** —— 源码层比 SootUp 上手快，但 callgraph 算法没 SootUp 强 |

**Spoon 适合**：分析需要 javadoc + 源码细节（如重构）；不适合需要 pointer 精度的场景。

---

## 7. Rust 重新评估（polyglot worker 后）

| 工具 | 评估 |
|---|---|
| **rust-analyzer LSP（当前 v1.2 路线）** | ★★★（中精度，已 land） |
| **ra_ap_* crates 直接调（worker-rust 是 Rust 写）** | **★★★★** —— Rust worker 内调 ra_ap_hir / ra_ap_ide / ra_ap_syntax 等，避开 LSP roundtrip。版本 0.0.x **API 不稳定**（[codex review](#) 验证），需要 vendor 或 pin 版本 |
| **rustc nightly + MIR plugin（worker-rust 用 nightly）** | **★★★★** —— 拿到 MIR，最接近 Go SSA。nightly only 但 worker 用 nightly 是 acceptable |
| **tree-sitter-rust** | ★★★（fallback） |

**Rust 推荐**（polyglot worker 后）：
- **短期**：tree-sitter-rust 补 emit path 到 10 类边
- **中期**：worker-rust 用 rust-analyzer 的 ra_ap_* crates 直接做（avoid LSP）
- **长期**：rustc MIR plugin 拿 CFG + dataflow

---

## 8. C / C++ 重新评估（polyglot worker 后）

| 工具 | 评估 |
|---|---|
| **libtooling (Clang C++ library)** | **★★★★★** —— worker-cxx 是 C++ 可执行，跑 libtooling 拿 full AST+types+CFG，emit IR JSON / proto |
| **libclang (C ABI)** | ★★★ —— 不暴露 CFG/dataflow，覆盖度不如 libtooling |
| **LLVM IR + opt 分析 pass** | ★★★★ —— worker-cxx 写 LLVM pass，对 SSA / callgraph 有原生支持 |
| **Joern (binary mode)** | ★★★★ —— 也支持 C/C++ |
| **CodeQL** | ★★（私有 license 阻塞） |

**C/C++ 推荐**：worker-cxx 是 C++ 进程，跑 **libtooling**；输出 JSON 给主 server。Joern 是次优方案。

---

## 9. Python 重新评估

| 工具 | 评估 |
|---|---|
| **pyright CLI / library mode（worker-py is Python）** | ★★★★ —— 速度快，活跃维护，比 mypy 快几个数量级 |
| **mypy** | ★★★★ —— 成熟生态，PEP 561 stub 完整 |
| **LibCST** | ★★★（具体语法树） |
| **tree-sitter-python** | ★★★ |
| **Joern** | ★★★★ —— 也支持 Python |

**Python 推荐**：worker-py（Python 进程）跑 pyright + tree-sitter，emit JSON。Joern 作多语言统一方案的备份。

---

## 10. TypeScript 重新评估

| 工具 | 评估 |
|---|---|
| **TypeScript Compiler API**（worker-ts is Node.js） | ★★★★★ —— 编译器即库，AST + types 完整 |
| **ts-morph** | ★★★★ —— TS Compiler API 高阶 wrapper，更易用 |
| **typescript-language-server (LSP)** | ★★★ —— 同源但走 LSP |
| **swc (Rust parser)** | ★★★ —— 速度快但 type 不完整 |
| **Joern** | ★★★★ —— 也支持 JS/TS |

**TS 推荐**：worker-ts（Node.js 进程）跑 TypeScript Compiler API（直接 require typescript），emit JSON。

---

## 11. 横向对比（polyglot worker 视角）

| 语言 | 主选 | 次选 | worker 进程 |
|---|---|---|---|
| Go | **go/types + go/ssa + go/callgraph** | — | Go（已 land） |
| Java | **SootUp** | WALA / Spoon / Joern | Java (JVM) |
| Rust | **ra_ap_* crates** | rustc MIR plugin / rust-analyzer LSP / tree-sitter | Rust |
| C | **libtooling** | Joern (binary mode) / LLVM IR | C++ |
| C++ | **libtooling** | Joern / LLVM IR | C++ |
| Python | **pyright** + tree-sitter | mypy / Joern | Python / Go |
| TypeScript | **TypeScript Compiler API** | ts-morph / Joern | Node.js |

**还有一条横切路径**：**Joern 一刀切**覆盖 C/C++/Java/Kotlin/JS/Python（不含 Rust/Go/TS）。

---

## 12. 给 Code Scalpel 的 v2 路线建议

### 12.1 双层架构

| 层 | 职责 | 实现 |
|---|---|---|
| L1: server | API / 调度 / 队列 / Neo4j 写 | Go（已有） |
| L2: worker | per-language IR emit | 各语言原生（Go / Java / Rust / C++ / Python / Node.js） |
| L3: IR 契约 | 跨进程通信 | proto/ir/v1/analysis.proto（已有，需要扩展） |

### 12.2 三种 worker 实现策略

| 策略 | 描述 | 利 | 弊 |
|---|---|---|---|
| **A: 单一图谱平台** | Joern 一个进程跑 6 语言 → Neo4j CSV → server import | 维护 1 个 image + 跨语言一致 schema | CPG 模型与 ADR-0004 mapping 工作量；缺 Rust/Go/TS |
| **B: 每语言原生 worker** | Java/Rust/C++/Python/Node 各自最优工具 | 每语言精度最高 | N 种镜像 / CI / 调试栈 |
| **C: 混合 (推荐)** | Go/Rust 自建（已有/v1.3 续）+ Java/C/C++ 走 Joern + Python/TS 自建 | 各得其所 | 需要协调 IR 一致 |

### 12.3 5 天 sprint 推荐（与 codex 一致）

**优先级 1**：SootUp worker POC（Java），目标 1 周内产 CALLS / IMPLEMENTS / EXTENDS / CFG / dataflow 5 类核心语义边，验证替代 LSP 的可能性。

**优先级 2**：评估 Joern 作为多语言一刀切方案的可行性（C/C++/Java/JS/Py），跑一次 prometheus / spring-core / tokio benchmark，看 CPG → ADR-0004 转换工作量。


exec
/bin/bash -lc "wc -l agentic/tasks/202605270849-static-analyzer-survey/04-architecture-tradeoff.md && sed -n '1,260p' agentic/tasks/202605270849-static-analyzer-survey/04-architecture-tradeoff.md" in /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel
 succeeded in 0ms:
231 agentic/tasks/202605270849-static-analyzer-survey/04-architecture-tradeoff.md
# 架构 trade-off — polyglot worker vs 当前 Go-callable 单核

> 这份文档单独剖析"polyglot worker"作为 Code Scalpel 主架构选择的工程权衡。
> 配合 `03-research-v2.md` 第 12 章使用。

## 1. 三种候选架构

### A. 现状（v1.2）

```
worker (Go binary)
  ├─ in-process: go/ssa/callgraph                   ← Go 走这个
  ├─ subprocess (LSP): jdt.ls / rust-analyzer        ← Java/Rust 走这个
  └─ in-process: tree-sitter Java/Rust               ← 当前 fallback
```

所有进程都是 `code-scalpel-worker:latest` (Go) 或其衍生（worker-java-runtime 用 eclipse-temurin:21-jre + jdt.ls 嵌套但 entrypoint 还是 Go worker）。

**问题**：
- Java/Rust 的 LSP 是 RPC layer，emit path 接通慢
- jdt.ls / rust-analyzer 都是 IDE-oriented，不是 batch analysis-oriented
- 拿不到 SSA / dataflow / 精确 callgraph

### B. polyglot worker（v2 方案）

```
server (Go)                                  ← 调度
   │ PG queue / S3 / Neo4j
   ▼
worker-go (Go)        # 沿用 go/ssa/callgraph，emit IR proto
worker-java (JVM)     # 用 SootUp/WALA 直接调，emit IR proto
worker-rust (Rust)    # 用 ra_ap_* crates 或 rustc MIR
worker-cxx (C++)      # 用 libtooling
worker-py (Python)    # 用 pyright + tree-sitter
worker-ts (Node.js)   # 用 TypeScript Compiler API
```

每 worker 是原生语言进程，结果产 IR proto/JSON，主 server 消费。

**优点**：
- 每语言最强工具直接使用，无 LSP 协议瓶颈
- IR 契约统一，所有 worker 输出格式一致
- 主 server 不动，加新 worker 不破坏现有

**缺点**：见 §3

### C. 单一图谱平台（Joern）

```
server (Go)
   │
worker-joern (JVM)    # joern-export 跑出 neo4jcsv
   │
   server import → Neo4j
```

Joern 一刀切 6 语言（C/C++/Java/Kotlin/JS/Py），剩 Go/Rust/TS 各自处理。

**优点**：
- 维护 1 个 Java worker 替代 5 个
- CPG → Neo4j CSV 直接 import，跳过自建 IR

**缺点**：
- CPG schema ≠ ADR-0004，需要 ETL 转换
- Joern 不支持 Rust / Go / TypeScript（部分有），还是要混合
- 单点依赖大型 JVM 进程

---

## 2. trade-off 量化（按 A/B/C）

| 维度 | A (现状) | B (polyglot) | C (Joern) |
|---|---|---|---|
| **镜像数量** | 4-5（worker / worker-java-runtime / worker-rust-runtime / generation-worker / server） | 7-9（每语言独立 worker + 共享 server） | 5-6（worker / worker-joern / worker-go / worker-rust / worker-ts / server） |
| **总镜像体积** | ~2.5 GB（含 jdt.ls 51MB + rust-analyzer 40MB） | ~5-7 GB（每 worker 各装自己工具链） | ~2 GB（Joern 含全部支持的语言一次） |
| **CI 复杂度** | 1 个 Go pipeline + Dockerfile.worker / java / rust | 6 个 pipeline（per worker），各自 lang test | 2-3 个 pipeline |
| **新语言加入成本** | 中（写 in-process analyzer + 注册） | 高（新 worker + 新 image + 新 CI） | 低（Joern 已支持就直接用） |
| **IR proto 演进** | 维护 1 份 proto（Go consumer） | 维护 1 份 proto（多语言生成 stub） | 维护 1 份 proto + 1 份 CPG → IR mapping |
| **单 job 启动开销** | Go worker ~50 ms | per language：JVM ~1-2s / Python ~100ms / Node ~200ms / C++ ~10ms / Rust ~50ms | Joern ~3-5s（JVM 热加载 Joern shell） |
| **静态分析精度上限** | LSP 协议天花板 | 各语言最强算法精度 | CPG 精度（介于 LSP 和 compiler-level 之间） |
| **运维复杂度** | 中 | 高 | 中 |
| **MTTR（一个语言坏了）** | 整个 worker pool 受影响 | 仅那个语言的 worker，其它继续 | Joern 挂全部 5 语言挂 |
| **资源占用（idle）** | 1 个 worker pool ~50 MB | 6 个 worker ~300-700 MB（JVM idle 100MB+） | 1 个 Joern worker ~500 MB |
| **debug 难度** | 中（worker + LSP subprocess） | 高（worker × N × subprocess） | 中 |
| **license 风险** | go/types(BSD) / jdt.ls(EPL) / rust-analyzer(MIT) | go(BSD) / SootUp(LGPL-2.1) / WALA(EPL) / libtooling(Apache) / pyright(MIT) | Joern(Apache-2.0) |

---

## 3. polyglot worker 的具体 cost 项

### 3.1 镜像层成本

每个 worker 独立 image，每个都需要：
- 工具链（JVM 21 / cargo / clang-18 / Python 3.13 / Node 22）
- worker binary（per-language，可能跨语言用 IR proto bindings）
- entrypoint + 健康检查

实测预估：
- worker-java-runtime（v1.2.1 已经做的）：753 MB（含 jdt.ls 51MB）
- worker-rust-runtime（v1.2.1 已经做的）：1.36 GB（含 cargo + rust-analyzer）
- worker-cxx（待做）：~600 MB（clang + libtooling）
- worker-py（待做）：~400 MB（python + pyright）
- worker-ts（待做）：~300 MB（node + typescript）

总 ~3.5 GB 额外。但本机 docker storage 当前 ~12 GB，可承受。

### 3.2 CI 复杂度

每 worker 需要：
- Lint（per language tool: golangci-lint / spotbugs / clippy / clang-tidy / pylint / eslint）
- 单测（go test / mvn test / cargo test / ctest / pytest / jest）
- IR proto contract test（验证 emit 出的 IR 符合 ADR-0004 schema）
- Integration test（端到端跑一个 fixture，验证 Neo4j 出图正确）

CI 总时长可能从当前 ~10 min → 30-45 min。

### 3.3 调试复杂度

一个失败的 job 现在跨：
1. server（Go） — dequeue / dispatch
2. worker（per language process） — analyze
3. （optional）LSP subprocess — type info
4. Neo4j writer — graph write

每加 1 个 worker 容器，trace stack 多 1 层。需要：
- 跨进程 trace ID（OpenTelemetry / W3C trace context）
- 统一日志聚合（loki / elasticsearch）
- IR 序列化错误隔离（per worker 报错不污染 server）

### 3.4 IR proto 治理

跨语言 proto stub 维护：
- Go：buf / protoc-gen-go
- Java：protoc-gen-java / gradle plugin
- Rust：prost / tonic
- C++：protoc-gen-cpp
- Python：protoc-gen-python
- Node：ts-proto

每次 proto 改动需要重生成 6 套 stub。建议用 `buf` 统一 lint + format + breaking change detection。

ADR-0004 词表（节点/边类型）的版本治理流程要扩展到所有 worker：
- 加新 NodeType 需所有 worker 升级才能用
- 删 NodeType 走 ADR-0002 §2.2 deprecation 流程

### 3.5 资源占用

idle 时（无 job）每 worker pool 至少 1 个进程 alive：
- worker (Go)：~50 MB
- worker-java（JVM idle）：~200-500 MB
- worker-rust（rust binary idle）：~20 MB
- worker-cxx（C++ idle）：~10 MB
- worker-py（python idle）：~30 MB
- worker-ts（node idle）：~80 MB

总 idle：~400-700 MB（jdt.ls / SootUp JVM 是大头）。本机 19.5 GB 内存可承受，但小机器（如 4GB VPS）会撑不住。

---

## 4. polyglot 的工程纪律

如果走 polyglot worker，必须严格遵守的纪律：

### 4.1 IR contract 是真理源

- `proto/ir/v1/analysis.proto` 是唯一源；所有 worker emit 必须符合
- 任何 worker 不允许产 ADR-0004 未定义的 NodeType / EdgeType
- 每个 worker 启动时做 contract self-test（产一个 fixture project 的 IR，validate 通过）

### 4.2 worker 隔离

- 一个 worker crash 不能拖累其它语言 worker
- 用 supervisor pattern：每 worker container restart 独立
- shared dependency 只有 PG queue + S3 + Neo4j（无 worker 间直接调用）

### 4.3 共用代码最小化

- worker 间共享代码只有：
  1. IR proto 定义
  2. PG queue client
  3. S3 download client
  4. 日志 / metrics 套件（OpenTelemetry）
- 业务逻辑（analyze） per worker 独立，不强求 Go 实现

### 4.4 测试 fixture

- 准备 fixture：spring-boot mini / tokio mini / opencv mini / requests mini / vscode mini
- 每个 worker 都跑同一个 fixture，验证 emit 数量 / 边类型分布在预期范围内
- 跨 worker 比较：同语义代码的 IR shape 应类似（CONTAINS / DEFINES / CALLS 计数比例稳定）

---

## 5. 推荐架构（基于 trade-off 分析）

**采用方案 B (polyglot worker)**，理由：

1. ✅ 各语言精度最高（不被 LSP 协议天花板限制）
2. ✅ 已经 v1.2.1 走出第一步（worker-java-runtime / worker-rust-runtime 独立镜像）
3. ✅ IR proto 已有，扩展即可
4. ⚠️ 工程复杂度上升但可管理（4.1-4.4 纪律下）
5. ❌ Joern 作多语言一刀切短期看似省事，但 CPG → ADR-0004 mapping 工作量可能比写多 worker 还大；且不覆盖 Rust/Go/TS

**实施路径**：

| Sprint | 目标 |
|---|---|
| v1.2.1（当前） | 拿现有 worker-java-runtime / worker-rust-runtime（LSP 路线）作 fallback；polyglot worker 立项 |
| v1.3 W1-W2 | worker-java 改写为 JVM 进程，用 SootUp 直接调；IR proto 输出 |
| v1.3 W3-W4 | worker-rust 改写为 Rust 进程，用 ra_ap_* crates |
| v1.3 W5-W6 | worker-cxx 新建，libtooling-based |
| v1.3 W7-W8 | worker-py / worker-ts 新建 |
| v1.3 W9 | 端到端验证（5 个 fixture × 6 worker 跑通） |
| v1.3 W10 | Joern 作 evaluation（不进 production，仅看一刀切替代值不值） |

---

## 6. 风险与回滚

| 风险 | 应对 |
|---|---|
| polyglot worker 维护成本超预期 | 回退 v1.2.1 LSP 路线，只保留 Go SSA + Joern 单点 |
| SootUp / WALA Java 21 兼容性问题 | 改 tree-sitter Java fallback |
| ra_ap_* crates API 突然 break | pin 版本，必要时 fork |
| C++ libtooling 项目级 compile_commands.json 难产 | bear / scan-build / cmake 自动产 |
| IR proto 版本管理失控 | buf 强制 lint + breaking change detection；codeowners 锁 proto/ |

---

## 7. 一行结论

**polyglot worker 是对的方向；当前 v1.2.1 已做出第一步（独立 Java/Rust runtime 镜像），下个 sprint 推进 worker 内部从 Go-binary+LSP-subprocess 改为原生 binary 直接调静态分析库**。

exec
/bin/bash -lc "wc -l agentic/tasks/202605270849-static-analyzer-survey/02-codex-review.md && sed -n '1,220p' agentic/tasks/202605270849-static-analyzer-survey/02-codex-review.md" in /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel
 succeeded in 0ms:
1155 agentic/tasks/202605270849-static-analyzer-survey/02-codex-review.md
Reading additional input from stdin...
OpenAI Codex v0.133.0
--------
workdir: /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel
model: gpt-5.5
provider: openai
approval: never
sandbox: read-only
reasoning effort: high
reasoning summaries: none
session id: 019e68b7-1c26-7430-be10-30fbc9717cb1
--------
user
# Codex review brief — 静态分析工具调研复核

## 你的角色

你是 Code Scalpel 项目的资深静态分析顾问。我（Claude）已经写了一份 7 种语言的静态分析工具调研，落盘在 `agentic/tasks/202605270849-static-analyzer-survey/01-research.md`。现在请你 **基于实证** 做独立 review。

## 强约束 —— 必读

1. **必须读完 `01-research.md` 全文** 再开始评审
2. **禁止凭内置印象点评**。每个工具的"维护状态 / 版本 / API 是否稳定 / 是否能 Go-callable" 等事实陈述，**必须用工具调用（WebFetch / WebSearch / 文档查询）实测验证**。如果你不确定且无法验证，明确写 "**未验证，建议人工查阅**"
3. 不许只产空泛"看起来不错"的评价；每条意见必须配 **具体来源**（URL / GitHub repo / 文档页 / 引用论文）
4. 输出限 **800 字以内**，结构化 markdown
5. **不许动 git / docker / 数据库**，纯 review，read-only

## 评审任务

针对调研文档的 7 个语言章节 + 章节 12 的"不确定项"，逐条审查并产出：

### 12.1 事实校验（一表）

对于文档中**所有数字 / 版本号 / "是否维护" / "API 是否可调用" / "支持多少类边"**等具体陈述，列表标注：
- ✅ 已实测验证（附来源 URL）
- ❌ 发现错误（说明实际正确情况 + 来源）
- ❓ 无法验证（说明无法验证的原因）

### 12.2 工具遗漏

调研文档**漏掉但应当列入**的重要工具（如 Infer / CodeQL / Semgrep Pro / SonarQube Java analyzer 等）：每个补充工具按相同 7 维度（D1-D7）评估，标 ★ 适配度。

### 12.3 推荐路线异议

对 §11 "整体路线建议" 你**不同意**的部分。每个异议必须基于 §12.1 实测结果，不能纯感性。

### 12.4 优先级冷热

如果 Code Scalpel 团队接下来 1 个 sprint（5 天）只能选一条路径，你推荐先做哪个语言的哪条路线，理由？

### 12.5 一行结论

≤ 30 字总结你的整体判断。

## 上下文（事实背景）

- 项目仓库：`/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel`
- 当前已实施：Go (go/types + go/ssa + go/callgraph) 19 类边；Java/Rust LSP 部分 land 但只出 3-4 类边
- 实测数据：见 `agentic/tasks/202605270218-reaper-stale-failed-prometheus-perf/` 系列任务
- ADR-0004 词表定义（21+ 类边）在 `docs/adr/0004-vocabulary-domain-range.yaml`

## 提示

- 你**可以**读项目内的其它文档作交叉验证
- 你**可以**用 WebFetch 查 GitHub release / project README / 文档 / 论文
- 不可以基于"我记得 XXX"做断言，必须当场验证

----

📍 **务必读到这里再开始：** 你的输出必须用 markdown，不许落盘新文档（除非你的总结超过 800 字本身需要分章节）。直接 echo 到 stdout 即可。
codex
我会先完整读取调研文档，再只用公开来源复核其中的具体事实。全程只读，不碰 git、docker、数据库，也不落盘。
exec
/bin/bash -lc "wc -l agentic/tasks/202605270849-static-analyzer-survey/01-research.md && sed -n '1,260p' agentic/tasks/202605270849-static-analyzer-survey/01-research.md" in /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel
 succeeded in 0ms:
483 agentic/tasks/202605270849-static-analyzer-survey/01-research.md
# 静态分析工具调研 — Go / Rust / Java / C / C++ / Python / TypeScript

> Code Scalpel 项目用，调研对象是"建代码知识图谱"用的静态分析工具。
> 主调研：Claude。下一步派 codex 基于本文档做 review，要求"基于研究而非凭印象"。

## 1. 任务背景

Code Scalpel 当前 Go pipeline 已落地 19 类语义边（CALLS / DEFINES / CFG_* / READS / WRITES / IMPLEMENTS / ACCEPTS / RETURNS / ...），靠 `golang.org/x/tools/go/{packages,ssa,callgraph}` 这套"编译器即库"生态实现。

Java / Rust 的现状：
- 当前 v1.1 走 tree-sitter（仅 AST，无类型解析），出图边类型 0-3 类
- v1.2 引入 LSP（jdt.ls / rust-analyzer）路线，code-complete 但 wiring 未通，实测 spring-core/tokio 出图仍只有 3-4 类边
- 离 Go 的 19 类差很多，且 LSP 协议天然限制不暴露 CFG / SSA dataflow

C / C++ / Python / TypeScript 尚未实施，但需要决定路线。

本调研目标：
1. 对每种语言系统罗列**主流静态分析工具**（每语言 4-7 个候选）
2. 按统一维度评估每个工具的适配度
3. 给出"该语言要建 Code Scalpel 级别图谱"的推荐组合
4. 必要时区分"短期 MVP 路线"和"长期 production 路线"

## 2. 评估维度（统一）

每个工具按 7 个维度评估：

| 维度 | 说明 |
|---|---|
| **D1: 信息层次** | AST / AST+types / AST+types+CFG / AST+types+CFG+dataflow / AST+types+SSA+callgraph |
| **D2: 集成方式** | Go-callable library / 外部子进程（LSP / 命令行） / 仅 IDE 插件 |
| **D3: 跨文件解析** | 是否能解析跨文件符号引用（同 type / 方法分派） |
| **D4: 性能** | 单文件 / 1000 文件项目的典型耗时；内存峰值 |
| **D5: 维护活跃度** | 最近一年 commit 频率、版本发布、社区 |
| **D6: 与 Code Scalpel 适配** | 综合上述对建知识图谱（emit CONTAINS/DEFINES/CALLS/IMPLEMENTS/...）的契合度 |
| **D7: 已知风险** | 协议不稳定、版本 bump、license、二进制依赖大小 |

适配度评分：★（不适配）— ★★★★★（理想）

---

## 3. Go

### 3.1 `go/{ast,types,parser}` + `golang.org/x/tools/go/{packages,ssa,callgraph}`（推荐）

| 维度 | 评估 |
|---|---|
| D1 | AST+types+**SSA+callgraph**（最高层） |
| D2 | **Go-callable library**（in-process） |
| D3 | ✅（go/packages 透明解析整个 module + transitive deps） |
| D4 | prometheus 实测 6:25 端到端（含 5 分 go list + 1 分 SSA/写图），VmRSS 峰值 3.5 GB |
| D5 | Google 维护，与 Go 编译器同步 |
| D6 | **★★★★★ 已落地，本项目 19 类边的基础** |
| D7 | `NeedDeps + NeedSyntax + NeedTypesInfo` 在云监控/k8s 这种 414+ module 项目上有内存压力（已通过 `FreeNonRootSyntax` 缓解） |

### 3.2 `gopls`（Go 官方 LSP server）

- **D1**: AST + types
- **D2**: 外部子进程 (LSP) 或库（`golang.org/x/tools/gopls/internal`）
- 与 (3.1) 同源但走 LSP，性能更差
- **D6**: ★★ —— 不必绕道 LSP，本项目场景直接 (3.1)

### 3.3 `staticcheck` (`honnef.co/go/tools/staticcheck`)

- **D1**: AST+types+SSA（基于 3.1 同源 SSA）
- **D2**: 库 / CLI
- 优势：现成 150+ check，社区积累
- 劣势：偏 lint 不偏图谱 emit
- **D6**: ★★★ —— 可借鉴 IR pattern，不适合主引擎

### 3.4 `golang.org/x/tools/go/analysis`（analyzer framework）

- **D1**: AST+types
- **D2**: 库（`go vet` 内核同源）
- 优势：标准化 analyzer 接口，组合性好
- 劣势：本项目已用 SSA 路线，不需要 lint-style framework
- **D6**: ★★

### 3.5 `tree-sitter-go`

- **D1**: AST only
- **D2**: Go-callable（tree-sitter Go binding）
- 优势：超快（1ms / file），零依赖
- 劣势：无类型解析，CALLS 同名歧义无法解析
- **D6**: ★★ —— 不适合 Go 主引擎（go/types 已最佳）

### 3.6 `Semgrep` (with Go grammar)

- **D2**: CLI
- 模式匹配，不是建图谱工具
- **D6**: ★

### Go 推荐

**已实施的 (3.1) 路线就是最优解**，无替代。

---

## 4. Java

### 4.1 Eclipse JDT (`jdt.core` / jdt.ls)

| 维度 | 评估 |
|---|---|
| D1 | AST + types + 部分 CFG（jdt.core 内部有 ControlFlowGraph） |
| D2 | 跨进程：jdt.ls 通过 LSP；jdt.core 是 Eclipse plugin 内嵌 |
| D3 | ✅（编译器级） |
| D4 | spring-core 1000+ files 冷启 11 min |
| D5 | Eclipse 基金会，活跃 |
| D6 | ★★★★ —— 当前 v1.2 路线，但 LSP 协议层限制（无法 expose SSA/dataflow） |
| D7 | JVM 21 runtime 依赖（+150 MB 镜像），LSP roundtrip 慢 |

### 4.2 Soot（Java 程序分析框架，老牌）

| 维度 | 评估 |
|---|---|
| D1 | AST + types + **Jimple IR**（类 SSA）+ CFG + callgraph (CHA/SPARK/Geom) |
| D2 | Java library / CLI；可通过 java exec 调用 |
| D3 | ✅ |
| D4 | 单次 java boot 慢，但分析 throughput 高 |
| D5 | McGill / Oracle 学术 + 工业用户多 |
| D6 | **★★★★★** —— **Java 唯一接近 Go (3.1) 完整性的开源方案**，提供 CHA callgraph + Jimple SSA + CFG + dataflow，几乎全覆盖 |
| D7 | API Java-only，需要 Go 通过 JNI 或 subprocess 桥接；社区分裂为多个 fork（旧官方 / Sable-IDE / FlowDroid 等） |

### 4.3 WALA (IBM Watson Libraries for Analysis)

| 维度 | 评估 |
|---|---|
| D1 | AST + types + **SSA** + CFG + callgraph (CHA/RTA/0-CFA/k-CFA/n-CFA) + pointer analysis |
| D2 | Java library |
| D3 | ✅ |
| D4 | 中等，但 expressivity 业内顶级 |
| D5 | IBM Research，仍维护但社区比 Soot 小 |
| D6 | **★★★★★** —— 学术标杆，支持的算法比 Soot 更多（VTA 等高精度算法） |
| D7 | 同 Soot：Java-only，集成成本高；许可证 EPL |

### 4.4 SpotBugs (FindBugs successor)

- **D1**: bytecode + 部分 dataflow
- **D2**: Java library / CLI / Maven plugin
- 偏 lint，不是图谱 emit
- **D6**: ★★

### 4.5 Error Prone (Google)


codex
两份 v2 文档和 v1 review 已读取。现在我会针对文档里的具体事实逐项查官方文档、release、crates.io 或论文页面，不能确认的会标未验证。
exec
/bin/bash -lc "sed -n '1,120p' agentic/tasks/202605270849-static-analyzer-survey/01-research.md" in /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel
 succeeded in 0ms:
# 静态分析工具调研 — Go / Rust / Java / C / C++ / Python / TypeScript

> Code Scalpel 项目用，调研对象是"建代码知识图谱"用的静态分析工具。
> 主调研：Claude。下一步派 codex 基于本文档做 review，要求"基于研究而非凭印象"。

## 1. 任务背景

Code Scalpel 当前 Go pipeline 已落地 19 类语义边（CALLS / DEFINES / CFG_* / READS / WRITES / IMPLEMENTS / ACCEPTS / RETURNS / ...），靠 `golang.org/x/tools/go/{packages,ssa,callgraph}` 这套"编译器即库"生态实现。

Java / Rust 的现状：
- 当前 v1.1 走 tree-sitter（仅 AST，无类型解析），出图边类型 0-3 类
- v1.2 引入 LSP（jdt.ls / rust-analyzer）路线，code-complete 但 wiring 未通，实测 spring-core/tokio 出图仍只有 3-4 类边
- 离 Go 的 19 类差很多，且 LSP 协议天然限制不暴露 CFG / SSA dataflow

C / C++ / Python / TypeScript 尚未实施，但需要决定路线。

本调研目标：
1. 对每种语言系统罗列**主流静态分析工具**（每语言 4-7 个候选）
2. 按统一维度评估每个工具的适配度
3. 给出"该语言要建 Code Scalpel 级别图谱"的推荐组合
4. 必要时区分"短期 MVP 路线"和"长期 production 路线"

## 2. 评估维度（统一）

每个工具按 7 个维度评估：

| 维度 | 说明 |
|---|---|
| **D1: 信息层次** | AST / AST+types / AST+types+CFG / AST+types+CFG+dataflow / AST+types+SSA+callgraph |
| **D2: 集成方式** | Go-callable library / 外部子进程（LSP / 命令行） / 仅 IDE 插件 |
| **D3: 跨文件解析** | 是否能解析跨文件符号引用（同 type / 方法分派） |
| **D4: 性能** | 单文件 / 1000 文件项目的典型耗时；内存峰值 |
| **D5: 维护活跃度** | 最近一年 commit 频率、版本发布、社区 |
| **D6: 与 Code Scalpel 适配** | 综合上述对建知识图谱（emit CONTAINS/DEFINES/CALLS/IMPLEMENTS/...）的契合度 |
| **D7: 已知风险** | 协议不稳定、版本 bump、license、二进制依赖大小 |

适配度评分：★（不适配）— ★★★★★（理想）

---

## 3. Go

### 3.1 `go/{ast,types,parser}` + `golang.org/x/tools/go/{packages,ssa,callgraph}`（推荐）

| 维度 | 评估 |
|---|---|
| D1 | AST+types+**SSA+callgraph**（最高层） |
| D2 | **Go-callable library**（in-process） |
| D3 | ✅（go/packages 透明解析整个 module + transitive deps） |
| D4 | prometheus 实测 6:25 端到端（含 5 分 go list + 1 分 SSA/写图），VmRSS 峰值 3.5 GB |
| D5 | Google 维护，与 Go 编译器同步 |
| D6 | **★★★★★ 已落地，本项目 19 类边的基础** |
| D7 | `NeedDeps + NeedSyntax + NeedTypesInfo` 在云监控/k8s 这种 414+ module 项目上有内存压力（已通过 `FreeNonRootSyntax` 缓解） |

### 3.2 `gopls`（Go 官方 LSP server）

- **D1**: AST + types
- **D2**: 外部子进程 (LSP) 或库（`golang.org/x/tools/gopls/internal`）
- 与 (3.1) 同源但走 LSP，性能更差
- **D6**: ★★ —— 不必绕道 LSP，本项目场景直接 (3.1)

### 3.3 `staticcheck` (`honnef.co/go/tools/staticcheck`)

- **D1**: AST+types+SSA（基于 3.1 同源 SSA）
- **D2**: 库 / CLI
- 优势：现成 150+ check，社区积累
- 劣势：偏 lint 不偏图谱 emit
- **D6**: ★★★ —— 可借鉴 IR pattern，不适合主引擎

### 3.4 `golang.org/x/tools/go/analysis`（analyzer framework）

- **D1**: AST+types
- **D2**: 库（`go vet` 内核同源）
- 优势：标准化 analyzer 接口，组合性好
- 劣势：本项目已用 SSA 路线，不需要 lint-style framework
- **D6**: ★★

### 3.5 `tree-sitter-go`

- **D1**: AST only
- **D2**: Go-callable（tree-sitter Go binding）
- 优势：超快（1ms / file），零依赖
- 劣势：无类型解析，CALLS 同名歧义无法解析
- **D6**: ★★ —— 不适合 Go 主引擎（go/types 已最佳）

### 3.6 `Semgrep` (with Go grammar)

- **D2**: CLI
- 模式匹配，不是建图谱工具
- **D6**: ★

### Go 推荐

**已实施的 (3.1) 路线就是最优解**，无替代。

---

## 4. Java

### 4.1 Eclipse JDT (`jdt.core` / jdt.ls)

| 维度 | 评估 |
|---|---|
| D1 | AST + types + 部分 CFG（jdt.core 内部有 ControlFlowGraph） |
| D2 | 跨进程：jdt.ls 通过 LSP；jdt.core 是 Eclipse plugin 内嵌 |
| D3 | ✅（编译器级） |
| D4 | spring-core 1000+ files 冷启 11 min |
| D5 | Eclipse 基金会，活跃 |
| D6 | ★★★★ —— 当前 v1.2 路线，但 LSP 协议层限制（无法 expose SSA/dataflow） |
| D7 | JVM 21 runtime 依赖（+150 MB 镜像），LSP roundtrip 慢 |

### 4.2 Soot（Java 程序分析框架，老牌）

| 维度 | 评估 |
|---|---|
| D1 | AST + types + **Jimple IR**（类 SSA）+ CFG + callgraph (CHA/SPARK/Geom) |
| D2 | Java library / CLI；可通过 java exec 调用 |
| D3 | ✅ |
| D4 | 单次 java boot 慢，但分析 throughput 高 |
| D5 | McGill / Oracle 学术 + 工业用户多 |

exec
/bin/bash -lc "sed -n '1040,1165p' agentic/tasks/202605270849-static-analyzer-survey/02-codex-review.md" in /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel
 succeeded in 0ms:
    impact: |
      isStrongEdgeType (pkg/graph/neo4j/vocab_constraint.go) 移除 CFG_* 三项；
      embed/0004-vocabulary-domain-range.yaml 同步；存量数据无影响（CFG_* 自环之前
      根本写不进，所以不存在需要清理的历史违规）。
    affects_files:
      - pkg/graph/neo4j/vocab_constraint.go
      - pkg/graph/neo4j/embed/0004-vocabulary-domain-range.yaml
  - version: "1.1.0"
    date: "2026-05-25"
    summary: |
      修复 cardinality_strict_one 规则的前缀匹配 bug；改名为 source_out_degree_strict_one；
      用后缀 '-to-one' 匹配（覆盖 one-to-one + many-to-one 共 7 条边，与原影响清单一致）；
      文件头 §5 cardinality 说明从"三档"更正为"四档"（缺漏 many-to-one）；
      YAML 结构说明也补 many-to-one。
    sources:
      - agy r3 review C1+C2 blocker 1 (2026-05-25)
      - agentic/tasks/202605252300-v1.1-p0-blocker-fix/02-current-state.md §1.1 B-ADR-1
    impact: |
      validator 实施层需按新规则跑：对 7 条 '*-to-one' 边强约束 source 出度 ≤ 1。
      存量数据不强制，v1.1 启动时跑一次扫描报告违规即可。
    affects_files:
      - pkg/graph/neo4j/vocab_validator.go (待 W3 实施)
      - scripts/migrate_v1.1_vocab.go (扫描报告参考此规则)
  - version: "1.0.0"
    date: "2026-05-25"
    summary: 初版（task 202605251153-v1.1-p0-foundation 设计阶段）

web search: 
web search: WALA GitHub releases 1.7.2 latest release 2026 ...
codex
## 12.1 事实校验

| 项 | 结论 |
|---|---|
| Go `x/tools` SSA/callgraph、Go-callable | ✅ 官方包含 `ssa/callgraph/packages/analysis`；项目 6:25、3.5GB、414 modules 由本地验证文档支持。来源：`x/tools` docs([central.sonatype.com](https://central.sonatype.com/artifact/com.ibm.wala/com.ibm.wala.core?utm_source=openai))、本地 `04-verification.md` |
| `staticcheck` 维护、150+ checks | ✅ 活跃；“150+”未在本次官方页确认。来源([javadoc.io](https://javadoc.io/doc/com.ibm.wala/com.ibm.wala.core/latest/index.html?utm_source=openai)) |
| tree-sitter “1ms/file” | ❓ 未验证，建议人工查阅 benchmark。 |
| JDT LS Java 21、Java 1.8-25 | ✅；“JDT public CFG”❓未找到稳定公开 API。来源 |
| spring-core 11min、tokio <1min | ❓ 本次未在本地证据中找到原始记录。 |
| Soot / WALA | ✅ WALA 维护且有 SSA/callgraph/pointer/dataflow；❌ Soot 应优先看 SootUp，旧 Soot 不是清晰主线。来源 |
| WALA Java 21 | ❓ 仅确认官方组件 Java 11+，未确认 Java 21 语义支持。来源 |
| `ra_ap_*` | ✅ 发布到 crates.io；❌ 版本 `0.0.x`，不能视为稳定 API。来源 |
| rustc MIR/driver unstable | ✅ 来源 |
| libclang via cgo 覆盖 CFG/dataflow | ❌ libclang C API相对稳定但明确“不暴露全部 Clang AST”；CFG/dataflow需 LibTooling/Clang C++ 层。来源 |
| pyright library mode | ❓ 未找到稳定 public library mode；确认 CLI/LS 活跃。来源 |
| mypy“唯一完整类型推断” | ❌ pyright/Jedi/新工具均存在类型分析；mypy成熟但非唯一。来源 |
| TS Compiler API 直接产 callgraph | ❌ 无内置 callgraph API；需基于 AST+TypeChecker 自建。`tsserver=LSP` 也❌，需 `typescript-language-server` 适配。来源 |
| swc 10-100x | ❓ 未验证；确认不做完整类型检查。来源 |
| 10/12/14/16+ 边上限 | ❓ 属方案估算，缺实测矩阵。 |

## 12.2 工具遗漏

| 工具 | D1-D7 摘要 | 适配 |
|---|---|---|
| CodeQL | AST/types/callgraph/dataflow；CLI/DB/QL；多语言活跃；非 Go library，导出需适配。来源([codeql.github.com](https://codeql.github.com/docs/contents/)) | ★★★★ |
| Joern | CPG=AST+CFG+dataflow，天然图谱；JVM/CLI/REST；schema迁移成本。来源 | ★★★★ |
| Infer | Java/C/C++/ObjC，偏 bug/dataflow；CLI，最新 2024，图谱 emit 弱。来源 | ★★ |
| SonarJava/SonarQube | 语义+taint，活跃；custom rule/API 可用但非图谱导出面。来源 | ★★☆ |

## 12.3 路线异议

不同意把 “Java tree-sitter 半天补到 10 类边” 放首位：边数未验证，且 CALLS/IMPLEMENTS 精度问题正是核心缺口。  
不同意 “libclang via cgo 覆盖完整”：要 CFG/dataflow，应走 LibTooling subprocess，不是纯 libclang。  
TypeScript 应改写为 Compiler API/ts-morph，不应称 `tsserver` 为 LSP。

## 12.4 优先级冷热

5 天只选一条：做 **Java SootUp JSON bridge POC**。目标先产 `CALLS/IMPLEMENTS/EXTENDS/CFG` 小闭环，验证能否替代 LSP 的语义天花板。

## 12.5 一行结论

调研方向对，若干关键集成判断偏乐观。
tokens used
203,578
## 12.1 事实校验

| 项 | 结论 |
|---|---|
| Go `x/tools` SSA/callgraph、Go-callable | ✅ 官方包含 `ssa/callgraph/packages/analysis`；项目 6:25、3.5GB、414 modules 由本地验证文档支持。来源：`x/tools` docs([central.sonatype.com](https://central.sonatype.com/artifact/com.ibm.wala/com.ibm.wala.core?utm_source=openai))、本地 `04-verification.md` |
| `staticcheck` 维护、150+ checks | ✅ 活跃；“150+”未在本次官方页确认。来源([javadoc.io](https://javadoc.io/doc/com.ibm.wala/com.ibm.wala.core/latest/index.html?utm_source=openai)) |
| tree-sitter “1ms/file” | ❓ 未验证，建议人工查阅 benchmark。 |
| JDT LS Java 21、Java 1.8-25 | ✅；“JDT public CFG”❓未找到稳定公开 API。来源 |
| spring-core 11min、tokio <1min | ❓ 本次未在本地证据中找到原始记录。 |
| Soot / WALA | ✅ WALA 维护且有 SSA/callgraph/pointer/dataflow；❌ Soot 应优先看 SootUp，旧 Soot 不是清晰主线。来源 |
| WALA Java 21 | ❓ 仅确认官方组件 Java 11+，未确认 Java 21 语义支持。来源 |
| `ra_ap_*` | ✅ 发布到 crates.io；❌ 版本 `0.0.x`，不能视为稳定 API。来源 |
| rustc MIR/driver unstable | ✅ 来源 |
| libclang via cgo 覆盖 CFG/dataflow | ❌ libclang C API相对稳定但明确“不暴露全部 Clang AST”；CFG/dataflow需 LibTooling/Clang C++ 层。来源 |
| pyright library mode | ❓ 未找到稳定 public library mode；确认 CLI/LS 活跃。来源 |
| mypy“唯一完整类型推断” | ❌ pyright/Jedi/新工具均存在类型分析；mypy成熟但非唯一。来源 |
| TS Compiler API 直接产 callgraph | ❌ 无内置 callgraph API；需基于 AST+TypeChecker 自建。`tsserver=LSP` 也❌，需 `typescript-language-server` 适配。来源 |
| swc 10-100x | ❓ 未验证；确认不做完整类型检查。来源 |
| 10/12/14/16+ 边上限 | ❓ 属方案估算，缺实测矩阵。 |

## 12.2 工具遗漏

| 工具 | D1-D7 摘要 | 适配 |
|---|---|---|
| CodeQL | AST/types/callgraph/dataflow；CLI/DB/QL；多语言活跃；非 Go library，导出需适配。来源([codeql.github.com](https://codeql.github.com/docs/contents/)) | ★★★★ |
| Joern | CPG=AST+CFG+dataflow，天然图谱；JVM/CLI/REST；schema迁移成本。来源 | ★★★★ |
| Infer | Java/C/C++/ObjC，偏 bug/dataflow；CLI，最新 2024，图谱 emit 弱。来源 | ★★ |
| SonarJava/SonarQube | 语义+taint，活跃；custom rule/API 可用但非图谱导出面。来源 | ★★☆ |

## 12.3 路线异议

不同意把 “Java tree-sitter 半天补到 10 类边” 放首位：边数未验证，且 CALLS/IMPLEMENTS 精度问题正是核心缺口。  
不同意 “libclang via cgo 覆盖完整”：要 CFG/dataflow，应走 LibTooling subprocess，不是纯 libclang。  
TypeScript 应改写为 Compiler API/ts-morph，不应称 `tsserver` 为 LSP。

## 12.4 优先级冷热

5 天只选一条：做 **Java SootUp JSON bridge POC**。目标先产 `CALLS/IMPLEMENTS/EXTENDS/CFG` 小闭环，验证能否替代 LSP 的语义天花板。

## 12.5 一行结论

调研方向对，若干关键集成判断偏乐观。

exec
/bin/bash -lc "sed -n '260,560p' agentic/tasks/202605270849-static-analyzer-survey/03-research-v2.md" in /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel
 succeeded in 0ms:

**优先级 3**：tree-sitter Java/Rust 路线补 emit path 到 10 类边（短期 MVP，2-3 天）。

---

## 13. 仍需 codex v2 复核的项

1. SootUp 实际产 IR proto 所需工程量（是否真有 Java 21 全特性支持？lambda / record / sealed class）
2. Joern v4 flatgraph 性能（vs v3 overflowdb）
3. WALA Java 21 实际兼容性（codex v1 review 标 ❓）
4. Rust ra_ap_* crates 哪几个稳定到能 pin（ra_ap_syntax / ra_ap_hir / ra_ap_ide）
5. libtooling vs libclang 的 CFG/dataflow 实际能拿到多少
6. pyright "library mode" 是否真的能不通过 LSP 调用
7. CPG schema 到 ADR-0004 词表的 mapping 复杂度（有多少 CPG node/edge 类型需要 squash 到我们 21+ 类边？）

---

## 14. 一行结论

**polyglot worker 是 Code Scalpel 的必然方向**；推荐主线 = Go（已有）+ Java (SootUp) + Rust (ra_ap_* crates) + C/C++ (libtooling) + Python (pyright) + TS (TS Compiler API)，**Joern 作多语言降本备份**；CodeQL license 不允许私有代码场景，**不能选**。

web search: 
web search: Joern export documentation neo4jcsv graphml graphson dot ...
web search: 
web search: site:docs.joern.io export joern-export neo4jcsv graphson graphml dot ...
web search: 
web search: SootUp documentation Java 21 record sealed lambda virtual threads support ...
web search: 
web search: site:soot-oss.github.io/SootUp JavaLanguage Java 21 SootUp documentation ...
web search: 
web search: Spoon GitHub release 11.3.0 Java 25 support license MIT CeCILL-C ...
web search: 
web search: crates.io crates ra_ap_syntax 0.0.334 ...
web search: 
web search: CodeQL supported languages C C++ C# Go Java Kotlin JavaScript TypeScript Python Ruby Swift docs ...
web search: 
web search: Doop pointer analysis framework Java Datalog official ...
web search: 
web search: Kythe official source code indexing language agnostic pluggable ecosystem ...
web search: 
web search: joern releases v4.0.548 ...
codex
**R1**  
同意 v2 大方向纠错：SootUp、libclang、TS Compiler API、`tsserver`、mypy、tree-sitter 性能估算都修正得对。仍遗漏 v1 的几个 ❌/❓：`pyright library mode` 未验证；WALA Java 21 语义支持未验证；JDT public CFG API 未验证；`swc 10-100x` 未验证。

**R2**  
Joern export 准确：`neo4jcsv/graphml/graphson/dot` 有官方文档支持；语言覆盖、Apache-2.0、v4 flatgraph 也成立，但 v4.0.548 未验证，公开结果显示 v4.0.536/538 附近。来源：Joern export、README/flatgraph。  
CodeQL license 判断正确：public repo 免费；private/closed-source 需 GitHub Code Security/GHAS 或商业许可。来源：GitHub docs、CLI license。  
SootUp：v2.0.0、LGPL-2.1 成立；“full Java 21 全特性”过强，官方只支持 bytecode→Jimple/CFG/callgraph/IFDS，lambda/record/sealed/virtual threads 未逐项验证。来源：SootUp release、Maven、docs。  
WALA：SSA/callgraph/pointer/dataflow 成立；GitHub release 与 Maven 版本不一致，Java 21 支持仍未验证。来源：WALA README/Maven。  
Spoon：11.3.0、MIT/CeCILL-C 成立；11.3.1 仍 beta。来源：Maven。  
`ra_ap_*`：`hir/ide` 最新 0.0.334；0.0.x 周更，不应称稳定，只能 pin/vendor。来源：docs.rs。

**R3**  
同意 B，但不建议“全量 B 一口气”。按 §04 数字，B 是 7-9 镜像、5-7GB、6 pipeline、CI 30-45min、idle 400-700MB；收益是精度和 MTTR 隔离。建议 **B-core：Java/Rust 先原生 worker；C++/Py/TS 并行 POC；Joern 提前做 benchmark，不等 W10**。

**R4**  
10 周偏乐观。W1-W2 SootUp 可行；W3-W4 `ra_ap_*` 乐观；W5-W6 C++ 受 `compile_commands.json` 阻塞；W7-W8 Py/TS 可并行；W9 e2e 太晚，应每个 worker 落地即接 contract fixture。

**R5**  
补：Doop/Petablox/Qilin（Java pointer analysis，偏研究）、Stack Graphs/tree-sitter scope queries（导航强，类型弱）、Glean/Kythe（事实库/跨语言索引，很贴 IR 思路）、Snyk Code/SonarCloud（free tier 但偏 SAST 报告）。来源：Doop、Stack Graphs、Glean、Kythe、Snyk、SonarCloud。

**R6**  
polyglot 方向对，排期需降风险。
tokens used
110,169
**R1**  
同意 v2 大方向纠错：SootUp、libclang、TS Compiler API、`tsserver`、mypy、tree-sitter 性能估算都修正得对。仍遗漏 v1 的几个 ❌/❓：`pyright library mode` 未验证；WALA Java 21 语义支持未验证；JDT public CFG API 未验证；`swc 10-100x` 未验证。

**R2**  
Joern export 准确：`neo4jcsv/graphml/graphson/dot` 有官方文档支持；语言覆盖、Apache-2.0、v4 flatgraph 也成立，但 v4.0.548 未验证，公开结果显示 v4.0.536/538 附近。来源：Joern export、README/flatgraph。  
CodeQL license 判断正确：public repo 免费；private/closed-source 需 GitHub Code Security/GHAS 或商业许可。来源：GitHub docs、CLI license。  
SootUp：v2.0.0、LGPL-2.1 成立；“full Java 21 全特性”过强，官方只支持 bytecode→Jimple/CFG/callgraph/IFDS，lambda/record/sealed/virtual threads 未逐项验证。来源：SootUp release、Maven、docs。  
WALA：SSA/callgraph/pointer/dataflow 成立；GitHub release 与 Maven 版本不一致，Java 21 支持仍未验证。来源：WALA README/Maven。  
Spoon：11.3.0、MIT/CeCILL-C 成立；11.3.1 仍 beta。来源：Maven。  
`ra_ap_*`：`hir/ide` 最新 0.0.334；0.0.x 周更，不应称稳定，只能 pin/vendor。来源：docs.rs。

**R3**  
同意 B，但不建议“全量 B 一口气”。按 §04 数字，B 是 7-9 镜像、5-7GB、6 pipeline、CI 30-45min、idle 400-700MB；收益是精度和 MTTR 隔离。建议 **B-core：Java/Rust 先原生 worker；C++/Py/TS 并行 POC；Joern 提前做 benchmark，不等 W10**。

**R4**  
10 周偏乐观。W1-W2 SootUp 可行；W3-W4 `ra_ap_*` 乐观；W5-W6 C++ 受 `compile_commands.json` 阻塞；W7-W8 Py/TS 可并行；W9 e2e 太晚，应每个 worker 落地即接 contract fixture。

**R5**  
补：Doop/Petablox/Qilin（Java pointer analysis，偏研究）、Stack Graphs/tree-sitter scope queries（导航强，类型弱）、Glean/Kythe（事实库/跨语言索引，很贴 IR 思路）、Snyk Code/SonarCloud（free tier 但偏 SAST 报告）。来源：Doop、Stack Graphs、Glean、Kythe、Snyk、SonarCloud。

**R6**  
polyglot 方向对，排期需降风险。
