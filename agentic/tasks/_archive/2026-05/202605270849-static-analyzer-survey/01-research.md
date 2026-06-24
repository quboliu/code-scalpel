# 静态分析工具调研 — Go / Rust / Java / C / C++ / Python / TypeScript

> ⚠️ **本文档（v1）已被 `06-research-v3.md` 替代**。v1 有事实瑕疵（Soot 应是 SootUp / libclang 应是 libtooling / 缺 Joern/Glean 等关键工具）。最新版直接读 v3。
>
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

- **D2**: javac plugin
- **D6**: ★★ —— 同 SpotBugs，偏 lint

### 4.6 Spoon (INRIA)

| 维度 | 评估 |
|---|---|
| D1 | AST + types（基于 JSR-269） |
| D2 | Java library |
| D6 | ★★★ —— 比 Soot 简单，但只到 AST+types 层；无 SSA/callgraph |

### 4.7 tree-sitter-java

- **D1**: AST only
- **D6**: ★★★ —— v1.1 当前路线，可补到 ~10 类边（CONTAINS / DEFINES / IMPORTS / EXTENDS / IMPLEMENTS / FIELD_OF_TYPE / ACCEPTS / RETURNS / DECLARES / TYPE_PARAM_OF），CALLS 因同名歧义只能启发式

### Java 推荐

- **MVP 路线**：tree-sitter-java 补 emit path，目标 10 类边（无 CALLS 精度）
- **Production 路线**：Soot 或 WALA 走 JNI / subprocess 桥接，目标 15+ 类边（含精确 CALLS / IMPLEMENTS / pointer analysis）
- **当前 v1.2 LSP 路线**：可保留作中等精度选项，但 wiring 接通 + 性能（11 分钟）需 v1.2.1 sprint 续完

---

## 5. Rust

### 5.1 rust-analyzer (LSP + 内部 crates `ra_ap_*`)

| 维度 | 评估 |
|---|---|
| D1 | AST + types + HIR（high-level IR） |
| D2 | LSP（标准）/ ra_ap_* crates 理论可作 library 但 API 不稳定 |
| D3 | ✅ |
| D4 | tokio 实测 <1 min |
| D5 | rust-lang 官方 |
| D6 | ★★★★ —— 当前 v1.2 路线；可惜 LSP DocumentSymbol kind=19 (impl block) 等坑（已修） |
| D7 | LSP wiring + ra_ap_* 不稳定 API 风险 |

### 5.2 rustc 内部（HIR / MIR / THIR）

| 维度 | 评估 |
|---|---|
| D1 | AST + types + **HIR + MIR + THIR**（全套，含 SSA-like MIR） |
| D2 | rustc 内部，只能通过 nightly toolchain + `rustc_driver` 或 cargo plugin |
| D3 | ✅ |
| D6 | **★★★★★（理论上限）** —— MIR 是 Rust 唯一接近 Go SSA 的层 |
| D7 | API 完全 unstable，nightly 锁版本，每次 rustc 升级可能 break |

### 5.3 Clippy

- 基于 rustc 的 lint 框架
- **D6**: ★★ —— lint 工具，非图谱

### 5.4 Miri（MIR interpreter）

- **D1**: MIR + 解释执行
- 用于 UB 检测，非静态图谱
- **D6**: ★

### 5.5 cargo-callgraph / cargo-call-stack

- **D2**: cargo plugin
- 仅 callgraph 一项
- **D6**: ★★ —— 单维度工具，可借鉴

### 5.6 syn (proc macro AST library)

- **D1**: AST only
- **D2**: Rust library，Go 不能直接调用
- **D6**: ★ —— Go 接不上

### 5.7 tree-sitter-rust

- **D1**: AST only
- **D6**: ★★★ —— v1.1 路线，可补 ~10 类边

### Rust 推荐

- **MVP 路线**：tree-sitter-rust + 自建轻量 symbol table，目标 10 类边
- **中精度路线**：rust-analyzer LSP（当前 v1.2，已 land），目标 12-14 类边
- **理论上限路线**：rustc nightly + MIR plugin，目标 16+ 类边（含 CFG / dataflow），但 API 不稳定，运维成本高

---

## 6. C

### 6.1 Clang AST (`libclang` / libtooling)

| 维度 | 评估 |
|---|---|
| D1 | AST + types + CFG（`clang::CFG`）+ 部分 dataflow（`clang::dataflow`） |
| D2 | C++ library；C bindings (`libclang.so`) 可 Go-callable（cgo） |
| D3 | ✅ |
| D4 | 中等，每个 TU 独立编译 |
| D5 | LLVM 项目，旗舰活跃 |
| D6 | **★★★★★** —— C/C++ 的事实标准，覆盖完整 |
| D7 | 需要 `compile_commands.json`（CMake 自动产）；libclang ABI 跨版本会变 |

### 6.2 LLVM IR + LLVM Analysis Pass

| 维度 | 评估 |
|---|---|
| D1 | LLVM IR（类 SSA）+ callgraph + dataflow |
| D2 | clang -S -emit-llvm + opt CLI |
| D3 | ✅（含 cross-translation-unit LTO 模式） |
| D6 | ★★★★ —— 与 Go 的 SSA 直接对应；但需要先编译过 |

### 6.3 CIL (C Intermediate Language)

- 学术（OCaml 实现），不维护
- **D6**: ★

### 6.4 Frama-C

- 形式化验证 + 多 plugin（Value Analysis / Eva）
- 偏验证不偏图谱
- **D6**: ★★

### 6.5 Cppcheck

- 模式匹配 lint
- **D6**: ★★

### 6.6 Coccinelle

- 语义补丁（kernel 改造工具）
- **D6**: ★

### 6.7 tree-sitter-c

- **D6**: ★★

### C 推荐

**Clang AST (libclang) via cgo**（6.1）是唯一现实选择，覆盖完整。LLVM IR (6.2) 可作补充。

---

## 7. C++

### 7.1 Clang AST / libclang

同 (6.1)。C++ 的复杂模板系统 Clang 处理得相对最好。
- **D6**: ★★★★★

### 7.2 clang-tidy

- 基于 (7.1) 的 lint 框架
- **D6**: ★★★ —— 可借鉴 checker，不适合主图谱

### 7.3 LLVM IR

同 (6.2)。
- **D6**: ★★★★

### 7.4 PVS-Studio

- 商业，闭源
- **D6**: ★ —— 不可集成

### 7.5 include-what-you-use

- 单维度（include 依赖）
- **D6**: ★★

### 7.6 tree-sitter-cpp

- **D6**: ★★ —— C++ 语法过于复杂，tree-sitter 难做 ~10 类边

### 7.7 cppcheck

- **D6**: ★★

### C++ 推荐

**Clang AST (libclang) via cgo**。tree-sitter 不够（C++ 复杂度太高）。

---

## 8. Python

### 8.1 `ast` (stdlib)

- **D1**: AST
- **D2**: Python library；Go 通过 subprocess 调 python
- **D6**: ★★

### 8.2 `mypy`

| 维度 | 评估 |
|---|---|
| D1 | AST + 推断出的 types（gradual typing） |
| D2 | Python library；可 subprocess 调 |
| D3 | ✅（PEP 561 stub） |
| D6 | ★★★★ —— Python 唯一有完整 type inference 的开源工具 |

### 8.3 `pyright` / `pylance` (Microsoft)

- **D1**: AST + types
- **D2**: Node.js / pyright CLI；不易直接库调用
- 比 mypy 快几个数量级
- **D6**: ★★★★

### 8.4 `pylint`

- lint，非图谱
- **D6**: ★★

### 8.5 `LibCST` (Instagram)

- **D1**: 具体语法树（含 trivia）
- 偏 codemod
- **D6**: ★★★

### 8.6 `jedi`

- 自动补全引擎，含部分 type inference
- **D6**: ★★

### 8.7 `pyflakes`

- 简单 lint
- **D6**: ★

### 8.8 tree-sitter-python

- **D6**: ★★★

### Python 推荐

- **MVP 路线**：tree-sitter-python + Python stdlib 工具补 type 信息
- **Production 路线**：pyright（速度快）或 mypy（生态成熟），通过 LSP 或 CLI 桥接

---

## 9. TypeScript

### 9.1 TypeScript Compiler API (`typescript` npm)

| 维度 | 评估 |
|---|---|
| D1 | AST + types + 部分 CFG（用于 narrow analysis） |
| D2 | Node.js library；Go 通过 subprocess 或 wasm 调 |
| D3 | ✅（事实标准，VS Code 同源） |
| D6 | **★★★★★** —— TS 的事实标准 |
| D7 | Node.js runtime 依赖；TS 编译器初始化慢 |

### 9.2 `ts-morph`

- TypeScript Compiler API 的高阶 wrapper
- **D6**: ★★★★ —— API 更易用

### 9.3 `@typescript-eslint/parser`

- 基于 TS Compiler API
- 偏 lint
- **D6**: ★★

### 9.4 swc (Rust-based parser)

- **D1**: AST only（部分 type info via tsc 协作）
- **D2**: Rust library + Node binding
- 比 TS Compiler 快 10-100x，但 type inference 不完整
- **D6**: ★★★ —— 速度优势，但类型层缺失

### 9.5 Babel parser (`@babel/parser`)

- AST only
- **D6**: ★★

### 9.6 tree-sitter-typescript

- AST only
- **D6**: ★★★

### 9.7 tsserver（TypeScript LSP）

- 同 (9.1) 但走 LSP 协议
- **D6**: ★★★

### TypeScript 推荐

**TypeScript Compiler API**（9.1）或 **ts-morph**（9.2）通过 subprocess 桥接。tree-sitter 可作 fallback。

---

## 10. 横向对比表

| 语言 | 推荐工具 | 是否 Go-callable | 信息层次 | 实施工作量 | 边类型上限 |
|---|---|---|---|---|---|
| Go | go/types + go/ssa + go/callgraph | ✅（已实施） | AST+types+SSA+callgraph | 已 land | 19+ |
| Java | tree-sitter-java（MVP）/ Soot（prod） | tree-sitter ✅ / Soot 需桥接 | AST → +Jimple/SSA | 中-大 | 10 / 16 |
| Rust | tree-sitter-rust（MVP）/ rust-analyzer LSP（中精度）/ rustc MIR plugin（理论上限） | tree-sitter ✅ / LSP 子进程 / rustc unstable | AST → +types → +MIR | 中 / 中（已 land 部分） / 大 | 10 / 14 / 16+ |
| C | libclang via cgo | ✅（cgo） | AST+types+CFG | 中-大 | 16+ |
| C++ | libclang via cgo | ✅（cgo） | AST+types+CFG | 大 | 16+ |
| Python | tree-sitter-python + pyright LSP | tree-sitter ✅ / pyright 子进程 | AST → +types | 中 | 12 |
| TypeScript | TypeScript Compiler API via subprocess | 子进程 | AST+types | 中 | 12 |

---

## 11. 给 Code Scalpel 的整体路线建议

### 11.1 共识：**双路线并存**

每种语言提供两档：
- **broad-and-fast**（tree-sitter 路线）：默认 / 大项目（kernel/k8s 级别）/ 低维护成本
- **deep-and-slow**（compiler-level 路线）：精确 CALLS / IMPLEMENTS 敏感场景按需

### 11.2 各语言 MVP 优先级

1. **Java**: tree-sitter 补 emit path → 10 类边（短期半天投入）
2. **Rust**: tree-sitter 同上 + 已 land 的 rust-analyzer 作 opt-in
3. **C/C++**: libclang via cgo 是唯一现实路径，立项 v1.3 sprint
4. **Python**: tree-sitter 起步，pyright LSP 作 opt-in
5. **TypeScript**: TS Compiler API via subprocess

### 11.3 不推荐进生产的路径

| 路径 | 原因 |
|---|---|
| Soot / WALA 作为主引擎 | JNI 桥接维护成本高，Java-only API |
| rustc MIR plugin 作主引擎 | nightly only，API 不稳定 |
| LLVM IR (clang -S) 作主路径 | 需要先 compile 项目，工作流侵入 |
| 任何商业工具（PVS-Studio 等） | license 不允许，无 API |

---

## 12. 不确定项 / 需 codex 复核

以下我相对没把握，请 codex 务必查最新文档：

1. **WALA** 的最新版本号 + 是否仍维护 + 是否支持 Java 21
2. **Soot** 当前主流 fork（官方 / Sable-IDE / FlowDroid 哪个最活跃）
3. **rust-analyzer 的 `ra_ap_*` crates** 是否真的 publish 到 crates.io 作为可用 library，API 稳定度
4. **clang 的 Dataflow** framework (`clang/Analysis/FlowSensitive`) 实际能用程度
5. **pyright 是否有 library mode**（不通过 LSP）
6. **TypeScript 的 `typescript` npm package 是否能直接产 callgraph**
7. **Java treesitter 路径的具体边覆盖**：12 类边是否过于乐观
8. 是否漏了重要工具：Infer (Meta) 对 Java/C 的支持？CodeQL？SonarQube 的 emit API？
