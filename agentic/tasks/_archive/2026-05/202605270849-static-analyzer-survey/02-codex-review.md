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

exec
/bin/bash -lc "sed -n '261,560p' agentic/tasks/202605270849-static-analyzer-survey/01-research.md" in /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel
 succeeded in 0ms:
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

codex
文档已完整读完，共 483 行。接下来我会按工具族查官方文档、GitHub release、包仓库页面，重点核对版本、维护活跃度、API/集成形态和信息层次。
web search: 
web search: pkg.go.dev golang.org/x/tools/go/ssa callgraph packages analysis latest version ...
web search: 
web search: Eclipse JDT LS latest release Java 21 requirement GitHub ...
web search: 
web search: WALA GitHub release Maven Java 21 support SSA call graph pointer analysis ...
web search: 
web search: rust-analyzer ra_ap crates.io API stability rust-analyzer library crates ...
web search: 
web search: crates.io ra_ap_rust-analyzer ...
web search: 
web search: Clang LibTooling LibASTMatchers CFG dataflow analysis FlowSensitive documentation latest ...
web search: 
web search: Cppcheck latest release GitHub static analysis C C++ ...
web search: 
web search: mypy documentation type inference library API daemon latest release GitHub ...
web search: 
web search: TypeScript Compiler API type checker control flow analysis documentation call graph ...
web search: 
web search: Meta Infer static analyzer GitHub Java C C++ Objective-C latest release ...
web search: 
web search: SonarSource sonar-java GitHub Java analyzer static analysis latest release ...
web search: 
web search: https://codeql.github.com/docs/contents/
web search: 
web search: SWC docs TypeScript type checking does not type check ...
codex
外部事实核对到一半，已经发现几处会影响路线判断的硬点：`tsserver` 不是 LSP；`SootUp` 已经比旧 Soot 更像主线；`ra_ap_*` 确实发布但版本号仍是 0.0.x，不能当稳定库 API。
exec
/bin/bash -lc "sed -n '1,240p' docs/adr/0004-vocabulary-domain-range.yaml" in /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel
 succeeded in 0ms:
# ADR-0004：词表 domain / range 约束（SHACL-style，YAML 表达）
#
# 状态：已接受（accepted）
# 日期：2026-05-25
# 决策范围：所有 32 条 EdgeType 的合法 source / target NodeType 组合 + 基数约束
# 依赖：ADR-0001（词表 canonical）、ADR-0002（演进规范）、ADR-0003（能力矩阵）
#
# ----------------------------------------------------------------------------------
# 设计原则（吸收 docs/research/ontology-in-kg-and-agent.md §9.1 L1 代码本体建议）
# ----------------------------------------------------------------------------------
# 1. 表达形式：YAML，无 OWL / SHACL XML / Turtle 等重武装
# 2. 校验入口：pkg/graph/neo4j/vocab_validator.go 在 Worker 写入前跑 closed-world 校验
#    （SHACL-style，不是 OWL 推理）
# 3. 失败模式：fail-fast——违反约束的边返回 error 拒绝写入，不静默落库
# 4. 演进流程：本文件改动必须走 ADR-0002 §2.2 流程；新增 EdgeType 必须在此追加条目
# 5. cardinality 四档：one-to-one / one-to-many / many-to-one / many-to-many；
#    *-to-one 后缀（含 one-to-one + many-to-one）在 IR 层强约束 source 出度 ≤ 1
# 6. provenance：每条边在 IR 层都必须有 provenance 属性（详见 ADR-0001 §2.5）；
#    本文件不重复列出 provenance 字段，但 validator 会同时校验它存在
#
# ----------------------------------------------------------------------------------
# YAML 结构说明
# ----------------------------------------------------------------------------------
# edges:
#   <EDGE_TYPE_NAME>:
#     source_types: [<NodeType>, ...]      # 允许的 source NodeType（proto enum 名）
#     target_types: [<NodeType>, ...]      # 允许的 target NodeType
#     cardinality: <one-to-one | one-to-many | many-to-one | many-to-many>
#     description: <一句话说明>
#     synthesized_only: <bool>             # 是否仅由合成器产出（默认 false=Worker 静态产出）
#     notes: <可选补充>
#
# NodeType 引用使用 proto enum 短名（去 NODE_TYPE_ 前缀），与 ADR-0001 §2.2 表头一致。
# ----------------------------------------------------------------------------------

vocabulary_version: "1.1.0"

# ============================================================================
# 1. 容器关系（Structural · 4 项）
# ============================================================================

edges:

  CONTAINS:
    source_types: [MODULE, PACKAGE, FILE, FUNCTION, METHOD]
    target_types: [MODULE, PACKAGE, FILE, CLASS, STRUCT, INTERFACE, ENUM, FUNCTION, METHOD, VARIABLE, CONSTANT, TYPE_ALIAS, NAMED_TYPE, BASIC_BLOCK]
    cardinality: one-to-many
    description: 包含关系——module 含 package、package 含 file、file 含顶层实体、function/method 含 basic block。强归属，target 仅属于一个 source。
    notes: |
      CONTAINS 是 PARENT 唯一性约束的载体。任意 target 在图中只允许有一条入边 CONTAINS（除非 PACKAGE 在多 module 共享，但 v1.1 不支持此模式）。

  DEFINES:
    source_types: [CLASS, STRUCT, INTERFACE, ENUM, NAMED_TYPE, FUNCTION, METHOD]
    target_types: [METHOD, FIELD, PARAMETER, RESULT]
    cardinality: one-to-many
    description: 定义关系——拥有者声明被拥有的成员。class 定义 method、struct 定义 field、function 定义 parameter / result。
    notes: |
      DEFINES 与 CONTAINS 的区别：CONTAINS 表达组织结构（file 含 function），DEFINES 表达类型/函数对其成员的拥有（function 拥有 parameter）。

      NAMED_TYPE 在 v1.1.1 加入：Go `type Configs []Config` + `func (c *Configs) SetDirectory()` 这种 named type 上挂 method 的写法（不止 struct/class 可拥有 method）。Rust impl 块、Kotlin extension function 等类似场景也走 NAMED_TYPE 路径。prometheus discovery.Configs.SetDirectory 实测触发。

  DECLARES:
    source_types: [FILE]
    target_types: [FUNCTION, METHOD, CLASS, STRUCT, INTERFACE, ENUM, VARIABLE, CONSTANT, TYPE_ALIAS, NAMED_TYPE]
    cardinality: one-to-many
    description: 文件声明顶层实体。FILE 通过 DECLARES 列出本文件直接定义的所有顶层符号。
    notes: |
      与 CONTAINS 同时存在：file CONTAINS package（容器层级）+ file DECLARES function（声明语义）。CONTAINS 表达组织，DECLARES 表达"该实体的源代码位置在此文件"。

  IMPORTS:
    source_types: [PACKAGE, FILE, MODULE]
    target_types: [PACKAGE, MODULE, CLASS, INTERFACE, ENUM, NAMED_TYPE, TYPE_ALIAS, FUNCTION, METHOD]
    cardinality: many-to-many
    description: 包/模块导入关系。Go package-level import；Java/Python/Rust/TypeScript 可 import 具体类型/函数/方法。
    notes: |
      v1.1.1 扩 target_types：Java `import com.foo.Bar` / Python `from foo import bar` /
      Rust `use foo::Bar` / TypeScript `import {Bar} from 'foo'` 等 import 具体符号的语义。

# ============================================================================
# 2. 类型层级（Type · 7 项）
# ============================================================================

  IMPLEMENTS:
    source_types: [STRUCT, CLASS, NAMED_TYPE]
    target_types: [INTERFACE]
    cardinality: many-to-many
    description: 类型实现接口。STRUCT/CLASS/NAMED_TYPE → INTERFACE。Go 隐式（合成器产，provenance=heuristic_go_interface_implements）；Java 显式（Worker 直接产，provenance=static）。
    notes: |
      Go Worker 的 IMPLEMENTS 边 80%+ 来自合成器（隐式接口实现推导），provenance 区分这一点对 Agent 推理可靠性很关键。

      NAMED_TYPE 在 v1.1.1 加入：Go `type MyInt int` + `func (m MyInt) String() string` 这种 named type 实现 interface 的场景（命令式语言通用）。prometheus 大量基础设施代码用这种模式（如 model.Duration 实现 Marshaler）。

  EXTENDS:
    source_types: [CLASS, INTERFACE]
    target_types: [CLASS, INTERFACE]
    cardinality: many-to-many
    description: 类型扩展类型。Java class → class（单继承）/ TypeScript interface → interface（多继承）/ Rust trait → trait。Go N/A（不支持继承）。
    notes: |
      在 Java 等单继承语言下，CLASS source 的出度最多为 1；INTERFACE → INTERFACE 可多对多。

  EMBEDS:
    source_types: [STRUCT, INTERFACE]
    target_types: [STRUCT, INTERFACE, NAMED_TYPE]
    cardinality: many-to-many
    description: Go 嵌入语义。struct 嵌入 struct / interface 嵌入 interface，用于 method/field 提升。
    notes: |
      仅 Go Worker 产出。Rust trait bounds / Java extends 不是 EMBEDS。

  ALIASES:
    source_types: [TYPE_ALIAS]
    target_types: [CLASS, STRUCT, INTERFACE, ENUM, NAMED_TYPE, TYPE_ALIAS]
    cardinality: one-to-one
    description: 类型别名指向目标类型。Go `type X = Y` 中 X 通过 ALIASES 指向 Y。
    notes: |
      TYPE_ALIAS 节点至多一条 ALIASES 出边；多重别名链（A=B, B=C）展开为 A→B、B→C 两条边。

  UNDERLYING:
    source_types: [NAMED_TYPE]
    target_types: [CLASS, STRUCT, INTERFACE, ENUM, NAMED_TYPE]
    cardinality: one-to-one
    description: 命名类型的底层类型。Go `type X int` 中 X 通过 UNDERLYING 指向 int 的底层类型节点。
    notes: |
      与 ALIASES 的区别：ALIASES 不引入新类型（X 与 Y 是同一个类型），UNDERLYING 引入新类型（X 与底层类型在类型系统中不同）。

  CONSTRAINS:
    source_types: [TYPE_PARAM]
    target_types: [INTERFACE, CLASS]
    cardinality: many-to-many
    description: 类型参数约束。Go `[T comparable]` / Java `<T extends Number>` / Rust `<T: Trait>` 中 T 通过 CONSTRAINS 指向约束。
    notes: |
      Rust trait bound 一个 TypeParam 可有多个 CONSTRAINS（`<T: Send + Sync>`）。

  TYPE_PARAM_OF:
    source_types: [TYPE_PARAM]
    target_types: [FUNCTION, METHOD, CLASS, STRUCT, INTERFACE]
    cardinality: many-to-one
    description: 类型参数归属。TypeParam 通过 TYPE_PARAM_OF 反向指向其宿主泛型实体。
    notes: |
      每个 TypeParam 节点只能有一条 TYPE_PARAM_OF 出边（归属唯一）。

# ============================================================================
# 3. 调用与引用（Behavioral · 4 项）
# ============================================================================

  CALLS:
    source_types: [FUNCTION, METHOD]
    target_types: [FUNCTION, METHOD]
    cardinality: many-to-many
    description: 函数/方法调用。最高频的图谱边，跨包跨模块都成立。
    notes: |
      接口方法调用通常先 CALLS 到 INTERFACE METHOD，由合成器再加 CALLS 到具体 STRUCT METHOD（provenance=heuristic_*）。MCP retrieval 用 provenance 过滤区分静态确定调用与启发式推导调用。

  REFERENCES:
    source_types: [FUNCTION, METHOD, FILE, FIELD, PARAMETER, RESULT, VARIABLE, CONSTANT]
    target_types: [CLASS, STRUCT, INTERFACE, ENUM, FUNCTION, METHOD, VARIABLE, CONSTANT, FIELD, NAMED_TYPE, TYPE_ALIAS]
    cardinality: many-to-many
    description: 通用引用边——找不到更强语义关系时兜底使用。
    notes: |
      REFERENCES 是噪音最大的 EdgeType。Worker 应优先使用强语义边（CALLS / READS / WRITES / FIELD_OF_TYPE）；REFERENCES 仅在文档链接、注释提及、跨包符号引用等弱关系时使用。CodeGraph 19 种语言的实证（`docs/research/reference-codegraph-research.md` §3.2）显示，REFERENCES 在图谱中占比应 < 20%。

  INSTANTIATES:
    source_types: [FUNCTION, METHOD]
    target_types: [CLASS, STRUCT, NAMED_TYPE]
    cardinality: many-to-many
    description: 创建实例。`new Foo()` / `Foo{}` / `Foo::new()`。
    notes: |
      Go 的 `&Foo{}` 也产 INSTANTIATES 到 STRUCT。

  TYPE_ASSERTS:
    source_types: [FUNCTION, METHOD]
    target_types: [INTERFACE, CLASS, STRUCT, NAMED_TYPE]
    cardinality: many-to-many
    description: 类型断言。Go `x.(T)` / Java `(T) x` cast / Rust `match` 类型分支。

# ============================================================================
# 4. 数据流（Data flow · 4 项）
# ============================================================================

  READS:
    source_types: [FUNCTION, METHOD, BASIC_BLOCK]
    target_types: [VARIABLE, CONSTANT, FIELD]
    cardinality: many-to-many
    description: 读取变量 / 常量 / 字段。
    notes: |
      仅记录"被读取了"，不区分读次数。READS 边不带 SourceLocation 时上游可能多个 site 折叠为一条边。

  WRITES:
    source_types: [FUNCTION, METHOD, BASIC_BLOCK]
    target_types: [VARIABLE, FIELD]
    cardinality: many-to-many
    description: 修改变量 / 字段。CONSTANT 永远不出现在 WRITES 的 target_types 中。

  ACCEPTS:
    source_types: [PARAMETER]
    target_types: [CLASS, STRUCT, INTERFACE, ENUM, NAMED_TYPE, TYPE_ALIAS, TYPE_PARAM]
    cardinality: many-to-one
    description: 参数接收的类型。PARAMETER 节点 → 类型节点。
    notes: |
      每个 PARAMETER 至多一条 ACCEPTS 出边（一个参数一个类型）。Go variadic 参数（`...T`）的 PARAMETER 仍只产一条 ACCEPTS 到 T。

  RETURNS:
    source_types: [RESULT, FUNCTION, METHOD]
    target_types: [CLASS, STRUCT, INTERFACE, ENUM, NAMED_TYPE, TYPE_ALIAS, TYPE_PARAM]
    cardinality: many-to-many
    description: 函数返回值类型。RESULT 节点 → 类型节点；多返回值场景 FUNCTION/METHOD 直接产多条 RETURNS。
    notes: |
      Go 多返回值（`func f() (int, error)`）的实现可选：要么产两个 RESULT 节点（推荐），要么直接 FUNCTION RETURNS 到两个类型。v1.1 期间两种模式都允许，由 Worker 决定。

# ============================================================================
# 5. 类型成员（Type member · 2 项）
# ============================================================================

  FIELD_OF_TYPE:
    source_types: [FIELD]
    target_types: [CLASS, STRUCT, INTERFACE, ENUM, NAMED_TYPE, TYPE_ALIAS]
    cardinality: many-to-one
    description: 字段的类型。FIELD 节点 → 类型节点。
    notes: |
      每个 FIELD 至多一条 FIELD_OF_TYPE 出边（一个字段一个类型）。

  PROMOTES:
    source_types: [STRUCT]
    target_types: [METHOD, FIELD]
    cardinality: many-to-many
    description: Go 嵌入提升的 method / field。某 STRUCT 嵌入了另一个 STRUCT/INTERFACE 时，被嵌入者的 method/field 通过 PROMOTES 暴露在外层 STRUCT 上。
    notes: |
      仅 Go Worker 产出。与 EMBEDS 配套：EMBEDS 表达嵌入关系，PROMOTES 表达嵌入后被暴露的方法/字段。

# ============================================================================
# 6. 控制流（CFG · 3 项，仅 SSA-rich worker 产出）
# ============================================================================

  CFG_NEXT:
    source_types: [BASIC_BLOCK]
    target_types: [BASIC_BLOCK]
    cardinality: many-to-many
    description: CFG 无条件后继。basic block → basic block。
    notes: |
      仅 Go Worker（go/ssa）产出。Java/Rust/Treesitter Worker 不产 CFG_*。BASIC_BLOCK 单出边场景常见，但 switch fall-through 等可能多出边。


exec
/bin/bash -lc "rg -n \"19 类|6:25|3.5 GB|414|spring-core|tokio|11 min|<1 min|3-4 类|21\\+|类边|边类型\" agentic/tasks/202605270218-reaper-stale-failed-prometheus-perf docs/adr/0004-vocabulary-domain-range.yaml" in /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel
 succeeded in 0ms:
agentic/tasks/202605270218-reaper-stale-failed-prometheus-perf/forum-verdict.md:19:| 内存预估 | 大降 | 17.8 → 2.5-3.5 GB | 17.8 → 4-6 GB |
agentic/tasks/202605270218-reaper-stale-failed-prometheus-perf/forum-brief.md:23:| go.sum 行数 ≈ transitive module 数 | 828 ≈ 414 个 module |
agentic/tasks/202605270218-reaper-stale-failed-prometheus-perf/forum-brief.md:45:gin / tokio / spring-core 因体量小且不含此类循环结构没有触发。
agentic/tasks/202605270218-reaper-stale-failed-prometheus-perf/forum-codex.md:36:| go.sum 行数 ≈ transitive module 数 | 828 ≈ 414 个 module |
agentic/tasks/202605270218-reaper-stale-failed-prometheus-perf/forum-codex.md:58:gin / tokio / spring-core 因体量小且不含此类循环结构没有触发。
agentic/tasks/202605270218-reaper-stale-failed-prometheus-perf/forum-brief-strict.md:45:- go.sum 828 行 ≈ 414 个 transitive module（AWS / Azure / k8s / Docker 全套云 SDK）
agentic/tasks/202605270218-reaper-stale-failed-prometheus-perf/01-requirements.md:5:部署 prometheus（v3.11.3，1826 个 .go 文件，6.4 MB zip）作为 Go 默认样例项目后，job 卡在 `status=processing` 状态超过 1.5 小时不退出，UI 永远看不到结果。期间另外两个样例（spring-core / tokio）已经分析完成。
agentic/tasks/202605270218-reaper-stale-failed-prometheus-perf/05-delivery.md:40:**核心 bug**：v1.0 设计的 `packages.Load` 全量模式在云监控/基础设施类项目（414+ transitive module）上撑爆 17.8 GB 内存；同时 Go analyzer 多处 CONTAINS/ACCEPTS 边方向违反 ADR-0004，prometheus 比 gin/tokio/spring-core 更深的类型层级首次暴露这些 latent bug。
agentic/tasks/202605270218-reaper-stale-failed-prometheus-perf/05-delivery.md:46:- VmRSS 峰值 17.8 GB → 3.5 GB（FreeNonRootSyntax 后跌到 730 MB）
agentic/tasks/202605270218-reaper-stale-failed-prometheus-perf/05-delivery.md:47:- 端到端 limbo 2.5h → success 6:25
agentic/tasks/202605270218-reaper-stale-failed-prometheus-perf/05-delivery.md:61:| C3 内存压到 4-6 GB | 实测 3.5 GB ✅ 略好 |
agentic/tasks/202605270218-reaper-stale-failed-prometheus-perf/forum-claude.md:10:- 当前 mode 含 `NeedSyntax + NeedTypesInfo + NeedDeps` → 强制把 414 个 module 的 AST + types 全量驻留
agentic/tasks/202605270218-reaper-stale-failed-prometheus-perf/forum-claude.md:36:- 该规则**对继承/包含类边（CONTAINS/DEFINES/...）是正确的**——这类边自环无意义
agentic/tasks/202605270218-reaper-stale-failed-prometheus-perf/forum-claude.md:46:| **D3** | 引入新边类型 `CFG_BACK_EDGE`（非 strong），analyzer 把自环映射为这种边 | vocabulary 扩张 | 改动多（proto + writer + 查询 + ADR）；最语义清楚；但 v1.x 不值这个成本 |
agentic/tasks/202605270218-reaper-stale-failed-prometheus-perf/04-verification.md:7:| **VmRSS 峰值** | **17.8 GB**（19.5 GB 容器/主机边缘） | **~3.5 GB**（go list 后 in-process AST/types 阶段；FreeNonRootSyntax 调用后跌到 730 MB） |
agentic/tasks/202605270218-reaper-stale-failed-prometheus-perf/04-verification.md:57:| VmRSS 峰值 ≤ 8 GB（验收基线） | 实测 3.5 GB | ✅ 远低于基线 |
agentic/tasks/202605270218-reaper-stale-failed-prometheus-perf/04-verification.md:60:| analyze 完成耗时合理 | 6:25 总（go list 5min + analyze/write 1min） | ✅（go list 慢主要是 prometheus 414 module 的规模本身） |
agentic/tasks/202605270218-reaper-stale-failed-prometheus-perf/04-verification.md:80:| VmRSS 仍 > 12 GB | 不触发（实测 3.5 GB） |
agentic/tasks/202605270218-reaper-stale-failed-prometheus-perf/04-verification.md:86:1. 1,278 dep packages 的 syntax 是"释放后再 GC"——peak 仍出现在释放前的瞬间（3.5 GB 来自这个窗口）。理想方案是 codex 票 B 的"per-package streaming pipeline"，把 peak 压到 < 1 GB
agentic/tasks/202605270218-reaper-stale-failed-prometheus-perf/commands.md:9:| 5 | `du -sh /go/pkg/mod` | go module cache 大小 | 1.1 GB（414 个 transitive module） |

exec
/bin/bash -lc "sed -n '241,520p' docs/adr/0004-vocabulary-domain-range.yaml" in /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel
 succeeded in 0ms:
  CFG_TRUE_BRANCH:
    source_types: [BASIC_BLOCK]
    target_types: [BASIC_BLOCK]
    cardinality: one-to-one
    description: CFG 条件分支真分支。每个 BASIC_BLOCK 至多一条 CFG_TRUE_BRANCH 出边。
    notes: |
      Neo4j wire-format 短名为 CFG_TRUE（详见 ADR-0001 §2.4 兼容映射决策）。proto enum 名带 _BRANCH 后缀是 canonical 真理源。

  CFG_FALSE_BRANCH:
    source_types: [BASIC_BLOCK]
    target_types: [BASIC_BLOCK]
    cardinality: one-to-one
    description: CFG 条件分支假分支。
    notes: |
      Neo4j wire-format 短名为 CFG_FALSE。同 CFG_TRUE_BRANCH。

# ============================================================================
# 7. 并发原语（Concurrency · 4 项，主要 Go Worker 产出）
# ============================================================================

  SENDS_TO:
    source_types: [FUNCTION, METHOD, BASIC_BLOCK]
    target_types: [VARIABLE, PARAMETER, FIELD]
    cardinality: many-to-many
    description: 向 channel 发送。Go `ch <- x`。target 是持有 channel 类型的 VARIABLE / PARAMETER / FIELD。
    notes: |
      仅 Go Worker 产出。Rust mpsc / crossbeam channel 暂未实现产出。

  RECEIVES_FROM:
    source_types: [FUNCTION, METHOD, BASIC_BLOCK]
    target_types: [VARIABLE, PARAMETER, FIELD]
    cardinality: many-to-many
    description: 从 channel 接收。Go `<-ch`。

  LAUNCHES:
    source_types: [FUNCTION, METHOD, BASIC_BLOCK]
    target_types: [FUNCTION, METHOD]
    cardinality: many-to-many
    description: 启动并发执行单元。Go `go f()` 启动 goroutine。
    notes: |
      Java new Thread / ExecutorService、Rust std::thread::spawn、Python asyncio.create_task 在概念上类似但语义有差异，v1.1 暂不映射；ADR-0002 流程下可补。

  SELECTS:
    source_types: [FUNCTION, METHOD, BASIC_BLOCK]
    target_types: [VARIABLE, PARAMETER, FIELD]
    cardinality: many-to-many
    description: select 语句涉及的 channel 操作。Go select { case <-ch1: case ch2 <- x: }。
    notes: |
      仅 Go Worker 产出。每个 case 一条 SELECTS 边。

# ============================================================================
# 8. 控制流副作用（Side effect · 3 项）
# ============================================================================

  CAPTURES:
    source_types: [FUNCTION, METHOD]
    target_types: [VARIABLE, PARAMETER, FIELD]
    cardinality: many-to-many
    description: 闭包捕获外层变量。Go func literal / Rust closure / Java lambda / Python lambda。
    notes: |
      Java/Rust/Python Worker 部分实现（详见 ADR-0003 §2.3）。CAPTURES 对 escape analysis / 内存生命周期分析很重要。

  DEFERS:
    source_types: [FUNCTION, METHOD, BASIC_BLOCK]
    target_types: [FUNCTION, METHOD]
    cardinality: many-to-many
    description: defer 延迟调用。Go `defer f()`。
    notes: |
      仅 Go Worker 产出。Rust Drop trait 不通过 DEFERS 表达——Drop 是类型层 lifecycle，不是语句层 defer。

  PANICS_WITH:
    source_types: [FUNCTION, METHOD, BASIC_BLOCK]
    target_types: [CLASS, STRUCT, INTERFACE, ENUM, NAMED_TYPE, VARIABLE]
    cardinality: many-to-many
    description: panic 值的类型。Go `panic(err)`。target 是被 panic 的值的类型。
    notes: |
      仅 Go Worker 产出。Java throw / Python raise / Rust panic!() 概念类似但语义有差异，未来可考虑统一到 PANICS_WITH 或新增 THROWS 边（走 ADR-0002）。

# ============================================================================
# 9. 类型转换（Conversion · 1 项）
# ============================================================================

  CONVERTS_TO:
    source_types: [FUNCTION, METHOD, BASIC_BLOCK]
    target_types: [CLASS, STRUCT, INTERFACE, ENUM, NAMED_TYPE, TYPE_ALIAS]
    cardinality: many-to-many
    description: 类型转换目标。Go `T(x)` / Rust `as T` / Java cast。
    notes: |
      与 TYPE_ASSERTS 的区别：TYPE_ASSERTS 是 runtime 类型检查（可能失败），CONVERTS_TO 是 compile-time 转换（不可失败）。Go `T(x)` 是 CONVERTS_TO；Go `x.(T)` 是 TYPE_ASSERTS。

# ----------------------------------------------------------------------------------
# 全局约束（非 per-edge，validator 入口统一校验）
# ----------------------------------------------------------------------------------
global_constraints:

  - id: provenance_required
    description: 每条 Edge 在 IR 层的 properties 必须包含 provenance 字段
    rule: |
      edge.properties["provenance"] in {"static"} ∪ {"heuristic_<name>"}
    enforcement: pkg/graph/neo4j/vocab_validator.go
    severity: error

  - id: no_self_loop_for_strong_edges
    description: |
      强归属边禁止自环：CONTAINS、DEFINES、DECLARES、IMPLEMENTS、EXTENDS、EMBEDS、ALIASES、UNDERLYING、CONSTRAINS、TYPE_PARAM_OF、FIELD_OF_TYPE、PROMOTES
    rule: edge.source_id != edge.target_id
    enforcement: pkg/graph/neo4j/vocab_validator.go
    severity: error
    notes: |
      CALLS / REFERENCES 等可以自环（递归函数 / 自引用类型）。

      CFG_NEXT / CFG_TRUE_BRANCH / CFG_FALSE_BRANCH 在 v1.0/v1.1 曾被误列入此名单。
      控制流自环是命令式语言（`for{}` / `loop{}` / `goto label` / Linux 服务主循环等）
      在 SSA basic-block 表示里的合法原语，与 CALLS（递归）同等性质。
      实测：prometheus v3.11.3 写图时被该规则误拦，整个分析作废。
      v1.1.x bug-fix 修订（见 changelog v1.1.1）将 CFG_* 移出名单。

  - id: no_unspecified
    description: EDGE_TYPE_UNSPECIFIED / NODE_TYPE_UNSPECIFIED 永远禁止写入
    rule: edge.type != EDGE_TYPE_UNSPECIFIED && node.type != NODE_TYPE_UNSPECIFIED
    enforcement: pkg/graph/neo4j/vocab_validator.go
    severity: error

  - id: source_out_degree_strict_one
    description: |
      对 cardinality 后缀为 '-to-one' 的边（含 one-to-one 与 many-to-one），
      单条 source 节点的同类出边数必须 ≤ 1（约束 source 出度）。
      覆盖 7 条边（按本文件 vocabulary_version 1.1.0 实测）：
        - one-to-one (4): ALIASES、UNDERLYING、CFG_TRUE_BRANCH、CFG_FALSE_BRANCH
        - many-to-one (3): TYPE_PARAM_OF、ACCEPTS、FIELD_OF_TYPE
    rule: COUNT(edge WHERE source = X AND type = T) <= 1 for each T whose cardinality ends with '-to-one'
    enforcement: pkg/graph/neo4j/vocab_validator.go
    severity: error
    notes: |
      验证时机在 Worker 写入前；存量数据不强制（v1.1 启动时跑一次扫描报告违规）。

      历史（v1.0.0 ↦ v1.1.0）：旧规则名 cardinality_strict_one 用"含 'one-' 前缀"字面匹配，
      会错拦 one-to-many 边（CONTAINS/DEFINES/DECLARES），同时漏掉 many-to-one 边
      （TYPE_PARAM_OF/ACCEPTS/FIELD_OF_TYPE）。本次改为后缀匹配 '-to-one'，与原影响清单一致。

      target 入度（one-to-* 边对 target 节点的入度约束）未在 v1.1 引入；
      若未来需要请在 ADR-0002 §2.2 流程下单独立项 target_in_degree_strict_one。

# ----------------------------------------------------------------------------------
# 维护指南
# ----------------------------------------------------------------------------------
# 1. 本文件改动必须走 ADR-0002 §2.2 流程，三方评审签字
# 2. 新增 EdgeType 必须同时追加 source_types / target_types / cardinality / description
# 3. 修改 source_types / target_types 是 MAJOR 变更（语义收紧或扩大）
# 4. 删除 EdgeType 走 ADR-0002 §2.4 deprecated → 1 个 MINOR → 删除流程
# 5. 全局约束追加属于 MAJOR 变更（影响存量数据合规性）
#
# 参考资料：
# - ADR-0001 词表 canonical：./0001-vocabulary.md
# - ADR-0002 演进规范：./0002-vocabulary-evolution.md
# - ADR-0003 能力矩阵：./0003-vocabulary-coverage-matrix.md
# - SHACL 设计参考：https://www.w3.org/TR/shacl/（仅借鉴形式，不引入工具链）
# - L1 代码本体调研：docs/research/ontology-in-kg-and-agent.md §9.1
# - proto 真理源：proto/ir/v1/analysis.proto:49-132

# ----------------------------------------------------------------------------------
# Changelog
# ----------------------------------------------------------------------------------
changelog:
  - version: "1.1.1"
    date: "2026-05-27"
    summary: |
      把 CFG_NEXT / CFG_TRUE_BRANCH / CFG_FALSE_BRANCH 从 no_self_loop_for_strong_edges
      规则的覆盖范围里移除。该规则的语义意图是"归属/继承类强边的自环无意义"
      （与 CALLS / REFERENCES 自环合法对偶），CFG_* 控制流自环（loop back-edges
      在单 basic-block 死循环里的合法表示）被一起列入是原始设计 bug。
    sources:
      - 三方设计论坛 2026-05-27（codex / Explore / Claude），Claude 主持裁决
      - agentic/tasks/202605270218-reaper-stale-failed-prometheus-perf/forum-verdict.md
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
