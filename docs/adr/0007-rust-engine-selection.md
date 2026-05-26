# ADR-0007：Rust analyzer 引擎选型 — rust-analyzer

- **状态**：proposed（待用户同意）
- **日期**：2026-05-26
- **决策范围**：v1.2 sprint Rust analyzer 换语义引擎

---

## 1. 背景

v1.1 P2.1 实测：当前 `pkg/analyzer/treesitter/rust.go` 用 tree-sitter，仅产 6 NodeType + **0 EdgeType**。Rust 项目在 CS 上几乎完全不能用。

v1.2 sprint：换语义引擎补完 Rust。

## 2. 候选评估

| 引擎 | 语言 | 类型 | 维护方 |
|---|---|---|---|
| **rust-analyzer** | Rust | Rust IDE engine | rust-lang/rust-analyzer |
| syn crate | Rust | parser only | dtolnay |
| rustc lib (rustc_driver) | Rust | 编译器内部 IR | rust-lang |
| chalk + rustc_ast | Rust | Trait solver | rust-lang |

### 2.1 评估矩阵

| 维度 | rust-analyzer | syn | rustc_driver | chalk+ast |
|---|---|---|---|---|
| AST | ✅ | ✅ | ✅ | ✅ |
| Type inference | ✅ HIR | ❌ | ✅ | ✅ |
| Trait resolution | ✅ | ❌ | ✅ | ✅ |
| 跨 crate | ✅ | ❌（单文件）| ✅ | ✅ |
| macro 展开 | ⚠️ partial（declarative macro 完整、proc-macro 部分）| ❌ | ✅ 但需 nightly | ⚠️ |
| Cargo workspace 原生 | ✅ | ❌ | ✅ | ⚠️ |
| 增量分析 | ✅ 原生 | ❌ | ⚠️ | ⚠️ |
| Stable Rust API | ✅ LSP 稳定 | ✅ | ❌ unstable | ❌ |
| 集成方式（Go ↔ engine）| LSP | rustc binary | 需 nightly + 复杂 | 需深度集成 |
| 二进制体积 | ~80 MB | ~5 MB（rustc 本身）| 大（rustc 全部）| 大 |
| 启动时间 | 5-15s | <1s | 10-30s | 10-30s |
| 内存 | 300MB-1GB / project | 50 MB | 1-4 GB | 1-4 GB |
| 协议 / API 稳定 | ✅ LSP 标准 | ✅ | ❌ | ❌ |
| 生态成熟度 | ✅ rust-lang 官方 | ✅ 广泛使用 | ⚠️ | ❌ |
| 错误恢复 | ✅ IDE-grade | ✅ | ⚠️ | ⚠️ |

### 2.2 评估方法

| 维度（权重）| rust-analyzer | syn | rustc_driver |
|---|---|---|---|
| 类型 + Trait 解析（×3）| 5 | 1 | 5 |
| macro 处理（×2）| 4 | 1 | 5 |
| 集成稳定性（×2）| 5 | 5 | 2 |
| 跨 crate（×2）| 5 | 1 | 5 |
| 内存开销（×1）| 3 | 5 | 1 |
| 维护成熟度（×1）| 5 | 5 | 4 |
| **总分** | **39** | 15 | 30 |

### 2.3 关键 trade-off

- **rust-analyzer macro 处理不完整** vs **接口稳定 + 官方维护**
- **syn crate 完全没 type resolution** → 等于 tree-sitter，不解决问题
- **rustc_driver** 必须用 nightly Rust + 内部 API 可能 break → 工程风险高

## 3. 决策

**选 rust-analyzer，通过 LSP 协议集成**。

### 3.1 选择理由

1. **rust-lang 官方维护**：稳定迭代，跟随 Rust 版本演进
2. **HIR + Trait resolution**：CALLS / IMPLEMENTS (trait) / EXTENDS / 等核心 EdgeType 可拿
3. **LSP 协议标准**：与 Java JDT 集成方式一致（统一架构）
4. **错误恢复强**：增量编译 + IDE-grade
5. **macro 部分支持**：declarative macro 展开完整；proc-macro 限制可标 `provenance=heuristic_rust_macro_blackbox` 容忍

### 3.2 拒绝其它选项的理由

- **syn**：等同 tree-sitter，不能解析跨 crate / 类型，没价值
- **rustc_driver**：unstable + nightly only + 集成复杂度爆炸
- **chalk + ast**：实验级，工程不可用

## 4. 集成方案

### 4.1 LSP 进程管理

与 ADR-0006 Java JDT 同架构：
- 池化 rust-analyzer 进程
- 项目级独占（advisory lock 复用）
- 单请求 30s timeout / 进程 60s kill

### 4.2 LSP 请求映射 → 词表

| LSP 请求 | 拿到的信息 | 映射到 |
|---|---|---|
| `textDocument/documentSymbol` | 文件内 struct / enum / trait / fn / impl 树 | NodeType: STRUCT / ENUM / INTERFACE (trait) / FUNCTION / METHOD |
| `textDocument/callHierarchy/incomingCalls` | 谁调用某 fn | EdgeType: CALLS |
| `textDocument/typeHierarchy` | trait → 实现者 | EdgeType: IMPLEMENTS |
| Custom rust-analyzer ext: `rust-analyzer/runnables` | 测试 / 可执行入口（辅助）| — |

### 4.3 macro 处理（关键 limit）

| Macro 类型 | rust-analyzer 处理 | CS 策略 |
|---|---|---|
| Declarative macros (`macro_rules!`) | ✅ 完整展开 | 正常分析 |
| Procedural macros (`#[derive(...)]` / `#[proc_macro_attribute]`) | ⚠️ 部分（依赖 cargo expand）| 标 `provenance=heuristic_rust_macro_blackbox`；只产可见 NodeType |
| `#[cfg(...)]` 条件编译 | ✅ | 按 default features 分析 |

### 4.4 cargo workspace 识别

rust-analyzer 原生支持 multi-crate workspace。CS 实施时：
- 找到 `Cargo.toml` (workspace root)
- 把 Cargo.toml 路径作为 LSP `initialize` 的 root
- rust-analyzer 自动加载所有 workspace member crate

### 4.5 docker 集成

`deployments/docker-compose.yml` worker 加：

```yaml
worker:
  image: codescalpel-worker:v1.2
  volumes:
    - ra_cache:/.cargo  # 持久化 cargo registry cache + rust-analyzer cache
volumes:
  ra_cache:
```

Worker Dockerfile：
```dockerfile
RUN apt-get install -y rustup-init
RUN rustup-init -y --default-toolchain stable
RUN cargo install rust-analyzer --locked --version 0.4.x  # 锁版本
ENV PATH="/root/.cargo/bin:${PATH}"
```

## 5. 风险 + 缓解

| 风险 | 缓解 |
|---|---|
| rust-analyzer 启动慢（cold workspace ~15s）| 持久化 cargo + RA cache；docker volume |
| 内存爆（1GB+/项目）| 限 RUST_ANALYZER_MAX_MEMORY；监控 OOM |
| proc-macro 展开 limit | 标 provenance=heuristic；用户能区分 |
| 版本演进破坏 | 锁 0.4.x；CI test 版本 |
| LSP timeout / 卡死 | 同 ADR-0006 |
| 大 crate（rust-lang/rust 类）首次 ~2min | 跑前预热；CI 缓存 |

## 6. 替代方案 / 退路

如 W12 发现 rust-analyzer 路径有重大问题：

- **退路 A**：降级到 syn + 自己写一个简版 Trait resolver（高自研成本）
- **退路 B**：放弃 Rust 引擎，文档定位"Rust 仅结构索引（同 tree-sitter）"
- **退路 C**：等 rust-analyzer 上游修复后再做（推 v1.3）

## 7. 验收 + 实施路径

| 时机 | 项 |
|---|---|
| W1 spike | 起 rust-analyzer LSP + Go 通过 LSP 拿到 hello world crate 的 struct/fn 列表 |
| W7-W12 实施 | 见 v1.2 sprint kickoff 03-design.md §2 |
| W12 末 | demo crate e2e；CALLS ≥ 50 / IMPLEMENTS ≥ 5 |

## 8. 参考

- rust-analyzer: https://rust-analyzer.github.io/
- LSP: https://microsoft.github.io/language-server-protocol/
- `go.lsp.dev/protocol`: https://pkg.go.dev/go.lsp.dev/protocol
- ADR-0006（Java engine，同 LSP 架构）
