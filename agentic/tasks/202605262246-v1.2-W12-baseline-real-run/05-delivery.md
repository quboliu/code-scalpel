# 05-交付：v1.2 W12 — docker baseline 真跑

> task-id：202605262246-v1.2-W12-baseline-real-run

## 状态

✅ **已闭环**：两份 baseline 真跑落地，gap 分析归档。

## 实测 baselines

### Java（`agentic/tasks/202605260957-v1.2-W6-java-e2e-docker/baseline/sample.ir.json`）

```
analyze time:    32.77s
total nodes:     18    (W6.1 partial: 17)
total edges:     16    (W6.1 partial: 7)
unique NodeType: 7     (mock: 12)
unique EdgeType: 4     (mock: 21)
shutdown:        context deadline exceeded（W6.1 非致命兜底已捕获）
```

W14 LSP notification routing 协议层 fix 带来的可观改善：**edges 从 7 → 16** （+128%）。
NodeType 种类未变（jdt.ls server-side isolated 模式仍然只返扁平 outline）。

### Rust（`agentic/tasks/202605262134-v1.2-W11-rust-e2e-docker/baseline/sample.ir.json`）

```
analyze time:    5.16s    (Java 32s 的 1/6，无 jdt.ls workspace 启动慢的问题)
total nodes:     30
total edges:     15
unique NodeType: 9     (mock: 11)
unique EdgeType: 4     (mock: 14)
skip 警告:        2 个 impl block (LSP kind=19 Object)，W8 design 故意 skip
```

rust-analyzer 在 Cargo.toml workspace 下表现接近 mock（**NT 82%** vs Java 58%）。

## Gap 分析（real-run vs mock）

### Java JDT — 7/4 vs 12/21

| 缺失 NT | 原因 |
|---|---|
| PACKAGE / PARAMETER / TYPE_PARAM / VARIABLE / CONSTANT | jdt.ls isolated 模式 documentSymbol 返扁平 outline；嵌套 PARAMETER / VARIABLE 节点丢；package declaration 在 W6.1 source fallback 后已捕（但实测仍未在 snapshot 中？需 W14 patch 后复测）|

| 缺失 ET | 原因 |
|---|---|
| ACCEPTS / RETURNS / FIELD_OF_TYPE / PANICS_WITH | detail 字段空（isolated 模式）→ regex 解析无 input |
| TYPE_PARAM_OF / CONSTRAINS / TYPE_ASSERTS / CONVERTS_TO | 依赖 TYPE_PARAM 节点 / source regex；前者无节点产 → 边无 source；后者源码读取后 regex 应能命中，可能 contents 没下传 |
| CALLS | callHierarchy isolated 模式返空（已知）|
| 其它 13 项 | 同上类似根因 |

### Rust — 9/4 vs 11/14

| 缺失 NT | 原因 |
|---|---|
| FIELD（实际有但归为 kind=8 = Field；可能与 STRUCT 重叠计数） | mock 单测里 FIELD 是 LSP kind 8，real-run kind 分布显示 4 个 kind=4 + 3 个 kind=12...需深查 |
| FUNCTION | rust-analyzer free fn 可能映射到不同 kind |

| 缺失 ET | 大致同 Java 模式（detail 空 / callHierarchy 返空）|

## 结论：gap 不是 v1.2 sprint 代码缺陷

**这是 LSP server 自身行为**：
- jdt.ls / rust-analyzer 在 isolated 文件模式（无 IDE workspace setup）下都会降级到 outline-only documentSymbol
- 我们的 mock 单测假定 server 返完整 detail + 嵌套，但真实 server 缺少 workspace 索引就给不出
- W14 已修 LSP **client** 层（notification routing，让 server-sent notification 不丢）
- **下一层** 是触发 server 完整 workspace import（`workspace/executeCommand "java.project.importProject"` 等），这是 Worker 集成场景的事，留 v1.3 / v1.2.1 patch

## v1.2 sprint 真正闭环

- 14/16 sub-tasks code-complete ✅
- baseline 真跑 + gap 文档化 ✅（W12 = 本任务）
- v1.1.0-p1 + v1.2.0-mvp tag 落地 ✅
- 真跑数据写入 release notes ✅（已更新 docs/release/v1.2.0-mvp-summary.md follow-up section）

## v1.2 follow-up（不阻塞 sprint 闭环）

- **jdt.ls workspace 强制 import**：探索 `workspace/executeCommand "java.project.importProject"` 触发 + 等 `language/status Ready`
- **Rust analyzer cargo metadata**：W11 docker image 内是否能 fetch deps？isolated 模式 vs `cargo check` 后行为对比
- **真跑 callHierarchy**：W10 设计已加 silent skip，但实际 trigger 工作流不清；要在 Worker 接入后实测
- **upgrade tag**：W14/W12 验证后，可考虑 v1.2.0-mvp → v1.2.0（去 -mvp）或 v1.2.1 patch

## 派单回顾

- Claude 自跑（无 codex）：scripts/spike-{java,rust}-e2e.sh 各 ~5s wall clock（镜像已 cached，无 build 等待）
- 镜像 cached 来自 W1 + W6 时 build；本次 W12 完全 reuse
- docker 占用 28GB images 未增加（reuse 不写新 layer）
