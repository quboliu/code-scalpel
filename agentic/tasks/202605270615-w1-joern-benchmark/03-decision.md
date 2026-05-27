# W1 决策点：B-core vs C (Joern 一刀切) vs 混合

## 实测数据三角对照

### Java（spring-core 6.2.0）

| 指标 | jdt.ls LSP（v1.2.1 已 land） | **SootUp POC（Track A）** | **Joern v4 CPG（Track B）** |
|---|---|---|---|
| 分析耗时 | 11 min | **2.79s** | 10.25s |
| 输出边数 | 5,068 | **241,750** | 2,252,059 |
| 输出节点数 | 19,723 | 117,297 | 338,818 |
| **能可靠导出到 ADR-0004** | 3 类边 | **6 类（明确 1:1）** | 8-10 类（**需要 schema 转换**）|
| 稳定性（端到端 success） | ✅ | ✅ | ⚠️ joern-export 在 lambda/method ref NPE，需绕开 |
| Java 21 特性 | 部分 | lambda/record/virtual threads ✅，sealed partial | 兼容 Java 21 grammar，但 dataflow pass 有 bug |
| **CALLS 精度** | 中（LSP 协议层）| **高（CHA/RTA 选择多）** | 高（CFG/CDG/CALL 多视图） |

### Rust（tokio 1.41.0）

| 指标 | rust-analyzer LSP | **Joern v4 rust2cpg** |
|---|---|---|
| 输出边数 | 12,201 emit / 4,467 Neo4j（impl 修复后） | 107,267 |
| 边类型多样性 | 4-7 类 | 8 类 |
| ADR-0004 可 mapping | 5-7 类 | ~5 类 |
| 稳定性 | ⚠️ 需 ra_ap_* crates pin 0.0.334 周更 | ✅ stable export |
| 跨文件解析 | ✅ rust-analyzer 完整 | ✅ CPG 完整 |

### C（cpp-mini）

| 指标 | libtooling（未实施） | **Joern v4 c2cpg** |
|---|---|---|
| 输出边数 | n/a | 264 |
| 边类型多样性 | 预估 10-12 类 | 6 类 |
| 编译数据库依赖 | 需要 compile_commands.json | ✅ 不需 |
| 实施工作量 | 高（C++ worker + libtooling） | 低（直接跑 Joern） |

## 决策矩阵

| 路线 | Java | Rust | C/C++ | Python | TS | 维护负担 | 总评 |
|---|---|---|---|---|---|---|---|
| **B-core 全自建** | SootUp | ra_ap_* | libtooling | pyright | TS Compiler API | 高（5 worker × 5 toolchain） | 精度高、工程量大 |
| **C 全 Joern** | Joern | Joern | Joern | Joern + (TS 需 jssrc2cpg) | Joern | 低（1 worker JVM） | 精度中、export bug 风险 |
| **混合（推荐）** | **SootUp** | **Joern** | **Joern** | **Joern** | **TS Compiler API** | 中（3 toolchain） | 各取所长 |

## 推荐：**混合路线**

### 理由

1. **Java → SootUp** 而非 Joern：
   - SootUp 4x 更快（2.79s vs 10.25s）
   - SootUp **export 稳定**（直接 JSON），Joern joern-export 在 lambda/method ref NPE
   - SootUp 可保证 6 类核心边，Joern 需写 schema 转换层
   - Java 是 Code Scalpel 用户主要场景之一，必须最高优先级

2. **Rust → Joern** 而非自建 ra_ap_*：
   - tokio 实测 Joern 跑通 107K 边，预期超出
   - 自建需要 pin 0.0.x 周更 crate（维护风险）
   - rust-analyzer LSP 路线 v1.2.1 已 land 但实际边类型少
   - Joern 已经在跑 → 工程量小

3. **C/C++ → Joern**：
   - cpp-mini 边类型少（6 类）但能跑
   - libtooling 自建工作量大（C++ worker + compile_commands.json 依赖）
   - 大型 C 项目（Linux kernel）Joern 是业界已验证方案
   - Joern v1.3 W6 可以增量补 schema 转换覆盖更多边

4. **Python → Joern**：
   - 同上，Joern Python frontend 是 pysrc2cpg，无 license 风险
   - pyright library mode 未验证，不如 Joern 直跑

5. **TypeScript → TypeScript Compiler API**：
   - TS Compiler API 是事实标准，AST + types 完整
   - Joern 的 JS frontend 是 jssrc2cpg，对 TS narrow analysis 弱
   - Node.js worker 维护成本低

### 实施路线（v1.3 sprint）

| Week | 主线 | 并行 | 决策点 |
|---|---|---|---|
| W1 | ✅ 完成（本文档）| ✅ | 选混合路线 |
| W2 | **SootUp Java worker production 化**（基于 Track A POC） | Joern Scala script 库（CPG→IR proto 转换器）| — |
| W3 | SootUp worker 接 PG queue + IR proto | Joern Rust pipeline（worker-joern container）| 验证 SootUp 端到端 spring-core success |
| W4 | SootUp worker 落地 Neo4j 写 | Joern C/C++ pipeline | — |
| W5 | Joern Python pipeline | TS Compiler API worker POC | — |
| W6 | TS worker 接 PG queue | 端到端验证（5 fixture × 5 worker） | — |
| W7 | ADR-0004 v1.2 词表扩（OVERRIDES / REFERENCES / SATISFIES）+ Joern schema 转换层完整 | — | — |
| W8 | docs + 性能调优 | — | — |

### 关键差异 vs v3 调研建议

| v3 推荐 | W1 实测后修订 |
|---|---|
| ra_ap_* crates pin | **改 Joern**（API 不稳 + 维护重） |
| libtooling C/C++ | **改 Joern**（compile_commands.json 阻塞 + Joern 已能跑） |
| pyright Python | **改 Joern**（library mode 未验证 + 减少一个 worker 工具链） |
| 主线 SootUp Java | ✅ 保持 |
| TypeScript Compiler API | ✅ 保持 |

### 风险与回滚

| 风险 | 应对 |
|---|---|
| Joern joern-export 在 production Java 上 NPE | 用 Joern Scala script 绕过（本任务已验证可行） |
| Joern v4.x → v4.y schema bump | pin 版本 + CI 监控 schema diff |
| CPG → IR proto 转换层工作量超预期 | 缩范围到 5-6 类边（CONTAINS/DEFINES/CALLS/CFG_NEXT/REACHING_DEF），其它走 v1.4 |
| Joern Rust frontend 在大型 Rust 项目（如 rustc）挂 | 回退 rust-analyzer LSP（v1.2.1 已 land 作 fallback） |
| TS Compiler API 自建 callgraph 工作量大 | 退到 ts-morph wrapper，再退到 AST-only |

## 一行结论

**Java 走 SootUp（实测 4x 更快、export 稳定）；Rust / C/C++ / Python 走 Joern（一刀切覆盖 + 工程量小）；TypeScript 走 TS Compiler API。3 个 toolchain 替代 v3 建议的 5 个，维护负担降一半，精度损失可控**。

## 来源

- Track A SootUp POC：`agentic/tasks/202605270615-w1-sootup-poc/`
- Track B Joern benchmark（本任务）：`agentic/tasks/202605270615-w1-joern-benchmark/`
- Track C Glean/Kythe schema：`agentic/tasks/202605270615-w1-glean-schema-research/`
- v3 调研：`agentic/tasks/202605270849-static-analyzer-survey/06-research-v3.md`
