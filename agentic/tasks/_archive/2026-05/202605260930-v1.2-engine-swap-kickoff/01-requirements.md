# 01-需求分析：v1.2 sprint — Java + Rust analyzer 换语义引擎

> task-id：202605260930-v1.2-engine-swap-kickoff
> 上游：v1.1 P2.1 实测发现（commit `0a7384a`）+ 用户决策（2026-05-26）

---

## 1. 背景

v1.1 P2.1 实测发现 `pkg/analyzer/treesitter/{java,rust}.go` 仅产语法级 AST：

| 语言 | tree-sitter 实测 | proto 词表上限 | 覆盖率 |
|---|---|---|---|
| Java | 4 NodeType + 1 EdgeType | 17 (无 N/A) + ~28 | ~5% |
| Rust | 6 NodeType + 0 EdgeType | 16 (无 N/A) + ~25 | ~15% |
| Go（参照）| 14 NodeType + 23 EdgeType | 18 + 32 | ~78% |

tree-sitter 缺**类型解析、跨文件 binding、调用关系、数据流、CFG**等深度信息。Java/Rust 项目在 CS 上几乎不能做 callers / impact / data-flow 分析。

v1.1 sprint kickoff 把"补 Java/Rust 能力" 放 Optional P2，仅做矩阵实测。**用户拍板（2026-05-26）**：v1.2 sprint 主线**换引擎**——Java 用 Eclipse JDT、Rust 用 rust-analyzer。

## 2. 目标

- 把 Java/Rust analyzer 从 tree-sitter 升级到语义级引擎
- 实现 Java/Rust 的 CALLS / IMPLEMENTS / EXTENDS / READS / WRITES / 等深度 EdgeType
- 与 v1.1 现有 Worker 主流程（`pkg/worker/incremental_executor.go`、SHACL 校验、Neo4j 写入）兼容
- 不破坏 Go analyzer 能力
- 保留 tree-sitter analyzer 作 fallback 或 fast-path（用户未来"语义 + tree-sitter 融合"路线）

### 验收门槛（覆盖率目标）

| 语言 | NodeType 覆盖（不算 N/A）| EdgeType 覆盖 | 备注 |
|---|---|---|---|
| Java（换 JDT 后）| ≥ 12 / 17 | ≥ 22 / 28 | 接近 Go 80% 覆盖；CFG 推 v1.3 |
| Rust（换 rust-analyzer 后）| ≥ 12 / 16 | ≥ 18 / 25 | macro / proc-macro 限制可以容忍 |

## 3. 非目标

- 不重做 ADR-0001 词表（18+32 不变）
- 不删 tree-sitter analyzer（保留 fallback + 未来融合）
- 不做 Python / C / C++ 换引擎（语种优先级低，v1.3+ 决定）
- 不引入 SSA-rich 分析（v1.4+ 可能）

## 4. 输入

| 输入 | 用途 |
|---|---|
| v1.1 ADR-0001 词表（18 NodeType + 32 EdgeType）| 实施目标语义 |
| v1.1 ADR-0004 SHACL domain/range | 实施层 vocab_validator 校验 |
| v1.1 ADR-0003（v0.3.0，含实测 Java/Rust 列）| 当前能力基线 |
| v1.1 `pkg/worker/incremental_executor.go` | Worker 主流程接入点 |
| v1.1 `pkg/graph/neo4j/writer.go validateEdgeVocabulary` | SHACL 校验接入点 |
| ADR-0006（Java engine 选型，本 task 输出）| Java 引擎决策 |
| ADR-0007（Rust engine 选型，本 task 输出）| Rust 引擎决策 |

## 5. 输出

| 文档 | 内容 |
|---|---|
| `docs/adr/0006-java-engine-selection.md` | Java 引擎选型决策（JDT vs 候选）|
| `docs/adr/0007-rust-engine-selection.md` | Rust 引擎选型决策（rust-analyzer vs 候选）|
| `pkg/analyzer/javajdt/`（新包）| Java JDT 集成 |
| `pkg/analyzer/rustanalyzer/`（新包）| Rust rust-analyzer 集成 |
| `pkg/analyzer/treesitter/{java,rust}.go` | 保留 fallback；通过 analyzer registry 切换 |

## 6. 约束

- 全部新代码遵循 v1.1 sprint 已有规范（ADR-0002 词表演进、SHACL 校验、provenance）
- 新增 EdgeType 必须经 ADR-0002 演进流程（如果 JDT / RA 产新语义边）
- v1.2 sprint 期间 v1.1 main 仍可独立 ship
- 任何引擎集成必须 fallback 到 tree-sitter（避免引擎不可用时项目无法分析）
- LLM credential 处理规则（[[feedback_llm_creds_handling]]）

## 7. 风险

| 风险 | 严重度 | 缓解 |
|---|---|---|
| JDT 启动慢（首次 build index 几十秒）| 高 | 持久化 JDT workspace；增量 build；CI 缓存 |
| JDT 进程占内存（500MB+/项目）| 中 | 项目级隔离；Worker 池化复用 JDT 进程 |
| rust-analyzer 对 macro / proc-macro 支持限 | 中 | 容忍 macro 内代码识别为黑盒；标 provenance |
| LSP 协议版本兼容性 | 中 | 锁定 JDT / RA 版本；接口测试 |
| 实施周期长（10-16 周）| 高 | 分两段：W1-W6 Java，W7-W12 Rust；可独立 ship |
| Worker 改造引入 v1.0 / v1.1 回归 | 高 | feature flag `JavaEngine` / `RustEngine`；默认 tree-sitter |
| LSP 进程崩溃 / 卡死 | 中 | 进程级 timeout + restart；fallback to tree-sitter |

## 8. 验收（v1.2 整 sprint 闭环 gate）

- ✅ Java JDT analyzer 跑 spring-boot-demo 产 ≥ 12 NodeType + ≥ 22 EdgeType
- ✅ Rust rust-analyzer 跑 demo crate 产 ≥ 12 NodeType + ≥ 18 EdgeType
- ✅ SHACL 校验 0 reject
- ✅ Worker 主流程接入（feature flag 灰度）
- ✅ v1.1 main 行为不退化（关 flag 等价 v1.1）
- ✅ ADR-0006 + ADR-0007 落盘 + user 同意决策
- ✅ codex + agy r1 review PASS

## 9. 时间预算（粗）

| 阶段 | 周数 | 内容 |
|---|---|---|
| **W1** | 1 周 | ADR-0006 / 0007 用户审 + 选型决策；spike PoC（JDT / RA hello world）|
| **W2-W6** | 5 周 | Java JDT 集成 + analyzer 实施 + 单测 + 实跑 |
| **W7-W12** | 6 周 | Rust rust-analyzer 集成（含 macro 处理）|
| **W13-W14** | 2 周 | Worker 主流程接入 + feature flag 灰度 |
| **W15-W16** | 2 周 | E2E + benchmark + v1.2 demo + ship |

总计 **12-16 周**（与 v1.1 sprint 长度相当）。
