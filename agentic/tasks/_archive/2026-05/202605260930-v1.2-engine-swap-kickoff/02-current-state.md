# 02-现状分析：v1.2 换引擎前的 main 现状

> task-id：202605260930-v1.2-engine-swap-kickoff
> main HEAD：`0a7384a`（v1.1 P2.1 ADR-0003 校对后）

---

## 1. v1.1 sprint 完成度

| 项 | 状态 |
|---|---|
| P0 MVP gate (W1-W3) | ✅ 代码侧 |
| P1 gate (W5-W7) | ✅ 代码侧 |
| P2.1 ADR-0003 矩阵实测 | ✅ commit `0a7384a` |
| W4 MVP demo / W8 P1 gate 验收 | ⏳ user 协作 |
| P2.2 PARTIAL_UPDATE 设计 | ⏸️ 推 v1.2 P1 |
| P2.3 ontology layer | ⏸️ 推 v1.3 |

v1.1 sprint 当前**不阻塞 v1.2 sprint**。两个 sprint 可并行：v1.1 W8 用户验收 / v1.2 W1+ 我推进。

## 2. Java analyzer 现状

| 项 | 文件 | 状态 |
|---|---|---|
| 主入口 | `pkg/analyzer/treesitter/java.go` | 用 tree-sitter，产 CLASS / INTERFACE / METHOD / ENUM + CONTAINS |
| 辅助包 | `pkg/analyzer/java/{parser,types,collector}.go` | tree-sitter wrapper（早期实验代码，不直接产 proto IR）|
| Registry 注册 | `pkg/analyzer/registry.go` | "java" 语言 ID 关联 treesitter Java analyzer |
| 测试 | `example/testdata/java/Sample.java` | 1 个 Sample 文件 |

## 3. Rust analyzer 现状

| 项 | 文件 | 状态 |
|---|---|---|
| 主入口 | `pkg/analyzer/treesitter/rust.go` | tree-sitter，产 PACKAGE / STRUCT / INTERFACE / ENUM / FUNCTION / METHOD + 0 EdgeType |
| 辅助包 | 无独立 rust/ 目录 | — |
| Registry | "rust" → treesitter Rust | |
| 测试 | 无 demo project | 需要新建 |

## 4. Worker 主流程接入点

v1.1 P0.2 已实施完整 incremental analyzer 主流程（`pkg/worker/incremental_executor.go`）。新 Java/Rust analyzer 需要：

1. 实现 `pkg/analyzer.Analyzer` interface（参考 `pkg/analyzer/golang/analyzer.go`）
2. 注册到 registry（`pkg/analyzer/registry.go`）
3. 产出符合 v1.1 SHACL 校验的边（含 provenance 字段，按 ADR-0001 §2.5）
4. 可选：在 feature flag 控制下与 treesitter 互斥（灰度）

## 5. 引擎选型前置调研

### 5.1 Java 候选引擎

| 引擎 | 类型 | 解析层次 | 集成复杂度 | 备注 |
|---|---|---|---|---|
| **Eclipse JDT** | Java 标准 IDE 引擎 | ✅ AST + binding + 跨文件 | 中（LSP 或 batch）| **首选**，IntelliJ/Eclipse 都用它内核 |
| JavaParser | 独立 lib | ✅ AST + 部分 binding（弱）| 低（Go 通过 java -jar）| 太弱，不够强 |
| Spoon | 基于 javac | ✅ 强 AST 操作 + binding | 中-高 | 学术工具，工程化弱 |
| javac 直接 | JDK 自带 | ✅ 最深 IR | 高（Java VM in-process）| 难封装 |

### 5.2 Rust 候选引擎

| 引擎 | 类型 | 解析层次 | 集成复杂度 | 备注 |
|---|---|---|---|---|
| **rust-analyzer** | Rust 标准 IDE 引擎 | ✅ HIR + 类型 + 跨 crate | 中（LSP）| **首选**，rust-lang 官方维护 |
| syn | parser only | ✅ AST，无 type resolution | 低 | 太弱（同 tree-sitter 水平）|
| rustc lib | rustc_driver | ✅ 最深 MIR | 高（unstable nightly）| 不稳，不推荐 |

详细评估见 ADR-0006 + ADR-0007。

## 6. 与 v1.1 已有设计的兼容性

| 已有设计 | 兼容性 |
|---|---|
| ADR-0001 词表（18+32）| ✅ Java/Rust 新引擎只产现有 enum，不引入新类型 |
| ADR-0002 演进规范 | ✅ 若发现需新 EdgeType（unlikely），走 §2.2 流程 |
| ADR-0003 矩阵（v0.3.0）| ✅ Java/Rust 列大量 ❌ 将逐步变 ✅；commit changelog v0.4.0 |
| ADR-0004 SHACL | ✅ 新 analyzer 输出经 vocab_validator 校验 |
| ADR-0005 incremental | ✅ Worker 主流程不变；新 analyzer 通过 registry 切换 |
| Neo4j writer | ✅ 通过 validateEdgeVocabulary 校验；新边自动经 SHACL fail-fast |
| Metrics | 新增 `codescalpel_java_engine_*` / `codescalpel_rust_engine_*`（待 v1.2 实施时定）|

## 7. 依赖管理影响

| 引擎 | 体积 | 启动方式 | 资源 |
|---|---|---|---|
| Eclipse JDT | ~70-100 MB（含 JRE 依赖）| LSP 进程（jdt.ls）| 启动 ~10s，常驻 500MB/project |
| rust-analyzer | ~80 MB（含 rust-analyzer binary）| LSP 进程 | 启动 ~5-15s，常驻 300MB-1GB/project |

deployment 影响：
- docker compose worker container 需安装 Java VM + JDT + rust-analyzer
- image size 从 ~1GB 增到 ~1.5GB
- 启动时间增加 5-15s（容器内 LSP 进程冷启动）
