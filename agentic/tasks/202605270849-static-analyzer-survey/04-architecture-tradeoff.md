# 架构 trade-off — polyglot worker vs 当前 Go-callable 单核

> 这份文档单独剖析"polyglot worker"作为 Code Scalpel 主架构选择的工程权衡。
> 配合 `06-research-v3.md` 第 4 章使用（v3 替代了 v2 的 §12）。
>
> **v1 推荐方案 B 全量 → v2 codex review 后调整为 B-core**：见本文 §5。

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

## 5. 推荐架构（v2：codex R3 review 后修订）

**采用方案 B-core（不是 B 全量）**，理由：

codex v2 review (`05-codex-review-v2.md`) R3：
> 同意 B，但**不建议"全量 B 一口气"**。按 §2 表数字，B 是 7-9 镜像、5-7GB、6 pipeline、CI 30-45min、idle 400-700MB；收益是精度和 MTTR 隔离。建议 **B-core：Java/Rust 先原生 worker；C++/Py/TS 并行 POC；Joern 提前做 benchmark，不等 W10**。

**B-core 具体形态**：

| 层级 | v1 方案 B | v2 方案 B-core |
|---|---|---|
| 必做（首期） | 6 个独立 worker | Java + Rust 两个（成熟工具链好上手） |
| POC（并行） | — | C++ + Python + TypeScript（探路） |
| benchmark（提前） | — | **Joern W1 同步评估**（万一一刀切就省一半工作量） |
| Go | 沿用 | 沿用 |

### 5.1 修订后 sprint 路线（codex R4）

v1 时间表 10 周乐观，**关键阻塞点**：
1. C++ 受 `compile_commands.json` 阻塞（项目级 build system 依赖）
2. ra_ap_* 0.0.x 周更，pin/vendor 工作量比预期大
3. e2e 验证 W9 太晚，应**每个 worker 落地立刻接 contract fixture**

修订后路线见 `06-research-v3.md` §4.3，关键改动：

| Week | v1 计划 | v3 修订 |
|---|---|---|
| W1 | SootUp POC | SootUp POC **+ Joern multi-lang benchmark + Glean schema 调研** |
| W2 | SootUp 落地 | SootUp 落地 + **Java 21 lambda/record/sealed/virtual threads spike** |
| W3 | Rust ra_ap_* | Rust ra_ap_* **+ C++ libtooling 工具链 spike** |
| W5 | C++ libtooling | **Python/TS POC 并行**（C++ 提前到 W3） |
| W9 | e2e | **每 worker 落地立刻接 contract fixture**，W7 就跨语言验证 |

### 5.2 决策依赖（必须 W1 先做）

W1 三件并行：
- (a) SootUp Java POC
- (b) Joern benchmark（CPG → ADR-0004 mapping 工作量评估）
- (c) Glean Angle schema 调研（反哺 ADR-0004 词表设计）

**W1 结束的决策点**：
- 如果 (b) 显示 Joern CPG → ADR mapping **极小**，跳过 B-core 的 W3-W6 自建 worker，**走方案 C**
- 否则继续 B-core，W3 启动 Rust + C++ spike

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

## 7. 一行结论（v2 修订）

**polyglot B-core**（Java SootUp + Rust ra_ap_* 先做；C++/Py/TS POC 并行；Joern W1 同步 benchmark）**是经济合理的方向**；codex R3 反对全量一次性做 6 worker。
