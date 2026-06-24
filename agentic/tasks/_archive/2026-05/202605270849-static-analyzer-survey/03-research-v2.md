# 静态分析工具调研 v2 — polyglot worker 视角

> ⚠️ **本文档已被 `06-research-v3.md` 替代**。v3 整合了 codex v2 review (`05-codex-review-v2.md`) 的全部事实纠错 + 工具补充。请直接读 v3。
>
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
