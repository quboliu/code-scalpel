# 03-方案设计：v1.2 sprint 12-16 周 plan

> task-id：202605260930-v1.2-engine-swap-kickoff

---

## 1. Sprint 整体路线（W1-W16）

```
W1     :  ADR-0006 / 0007 选型 user 审 + spike PoC
            ├─ Java JDT hello world (起 jdt.ls 进程 + 解析 Sample.java)
            └─ Rust RA hello world (起 rust-analyzer + 解析 crate)

W2-W6  :  Java JDT 实施（5 周）
            ├─ W2: pkg/analyzer/javajdt/ 框架 + LSP client
            ├─ W3: NodeType 产出（17 个，除 N/A）
            ├─ W4: EdgeType 产出 batch 1（容器 + 类型层级 + 类型成员）
            ├─ W5: EdgeType 产出 batch 2（调用 + 数据流 + 类型转换 + 副作用）
            └─ W6: 单测 + spring-boot-demo e2e

W7-W12 :  Rust rust-analyzer 实施（6 周）
            ├─ W7: pkg/analyzer/rustanalyzer/ 框架 + LSP client
            ├─ W8-W9: NodeType + EdgeType batch 1
            ├─ W10-W11: EdgeType batch 2 + macro 处理
            └─ W12: Rust demo crate e2e

W13-W14 :  Worker 主流程接入（2 周）
            ├─ feature flag JavaEngine / RustEngine
            ├─ registry 切换逻辑
            └─ 灰度部署

W15-W16 :  E2E + benchmark + demo + ship
            ├─ Java: spring-boot-demo 跑完整 incremental + SHACL + MCP
            ├─ Rust: rust crate 跑完整
            ├─ benchmark 入 benchmark_runs (W2 P0.4 schema)
            ├─ v1.2.0-mvp demo + tag
            └─ Optional: tree-sitter + 语义引擎融合策略草稿
```

---

## 2. W1 详细 milestone（kickoff 后第一周）

### 2.1 ADR-0006 / 0007 user 审

- ADR-0006 Java engine 选型（推荐 JDT）
- ADR-0007 Rust engine 选型（推荐 rust-analyzer）
- 含候选 alternatives + 评估 matrix + 决策理由 + 风险

**等用户在 ADR 下 PR 加 ✓ 或者明确同意 / 修改后才进 W2**。

### 2.2 Spike PoC

#### 2.2.1 Java JDT spike

```bash
# 派 codex 双模型实施
mkdir -p pkg/analyzer/javajdt/spike/
# 目标：写一个最小 Go program，起 jdt.ls 进程 + 通过 stdio 发 LSP 请求 + 解析 example/testdata/java/Sample.java + 输出 class 列表
```

成功标志：能从 Sample.java 拿到一个 `[]{ClassName: "Sample", Methods: [...]}` JSON。证明 LSP 通路通。

#### 2.2.2 Rust rust-analyzer spike

```bash
mkdir -p pkg/analyzer/rustanalyzer/spike/
# 同上，用 rust-analyzer LSP；解析一个 hello world Rust crate
```

成功标志：能从一个 cargo crate 拿到 `[]Struct + []Function`。

PoC 完成 → W2 实施。

---

## 3. 角色分工

| 任务类型 | Human | Claude | Codex (spark + 5.5h) | Agy |
|---|---|---|---|---|
| ADR-0006 / 0007 起草 | review | ✅ | — | r1 review |
| LSP client 实施 | review | 设计 | ✅ 双模型实施 | — |
| Java/Rust analyzer 实施 | review | 设计 | ✅ 双模型实施 | review per gate |
| Worker registry 改造 | review | ✅ | — | — |
| feature flag wiring | review | — | ✅ | — |
| 单测 + e2e | review | — | ✅ 双模型 | r1 review |
| Benchmark + grafana | review | ✅ | — | — |
| 实测跑（依赖部署）| review | ✅ 主跑 | — | — |
| Demo / tag | ✅ | 主写脚本 | — | — |

---

## 4. 关键设计决策（待用户拍板）

### 4.1 LSP 进程管理

| 选项 | 含义 |
|---|---|
| **A. 每 Worker 实例 1 个 JDT / RA 进程**（按项目隔离）| 内存爆炸（每 project 500MB-1GB），但隔离好 |
| **B. Worker 池化 LSP 进程**（如 1 JDT 进程 ↔ N 项目分时复用）| 内存可控，但需要 project switch 逻辑 |
| **C. 一次跑完抛弃**（每个 job 启停 JDT / RA）| 启动开销 10-15s × 每 job，可能拖跨 incremental 路径 |

我推荐 **B**（池化）+ 进程级 timeout / restart fallback。

### 4.2 增量分析配合

v1.1 P0.2 Worker incremental 已实施 fingerprint baseline。新引擎集成时：

| 选项 | 含义 |
|---|---|
| **A. Skip 路径完全不调引擎**（与 v1.1 一致）| 引擎压力小，但首跑全量需 LSP 完整 reindex |
| **B. Skip 路径仍发送变更文件给 LSP**（保持 LSP workspace 同步）| 准确度更高，但 skip 路径 wall_clock 上升 |

我推荐 **A**（沿用 v1.1 incremental 策略）。

### 4.3 引擎不可用时 fallback

| 选项 | 含义 |
|---|---|
| **A. fallback 到 tree-sitter**（结构索引继续可用，深度边缺）| 用户体验降级但不中断 |
| **B. analyze 失败、标 AnalysisRun.failed**（用户重试）| 数据更"实事求是"但用户感知不友好 |

我推荐 **A**（fallback to tree-sitter）+ emit warning metric。

---

## 5. 验收门槛细化（v1.2.0-mvp tag 前）

### Java（W6 末）

| 项 | 标准 |
|---|---|
| NodeType 覆盖 | 12+ / 17（含 CLASS / INTERFACE / METHOD / FIELD / PARAMETER / RESULT 等核心）|
| EdgeType 覆盖 | 22+ / 28 |
| spring-boot-demo e2e | ✅ 跑通；CALLS ≥ 100 / IMPLEMENTS ≥ 5 / EXTENDS ≥ 5 |
| SHACL 0 reject | ✅ |
| 性能 | 单文件分析 ≤ 50ms 中位数 |
| 与 tree-sitter fallback | ✅ Java engine 关闭时仍可分析（结构索引）|

### Rust（W12 末）

| 项 | 标准 |
|---|---|
| NodeType 覆盖 | 12+ / 16 |
| EdgeType 覆盖 | 18+ / 25 |
| 一个 rust crate e2e | ✅；CALLS ≥ 50 / IMPLEMENTS（Trait）≥ 5 |
| macro 黑盒处理 | ✅ macro 内代码标 provenance=`heuristic_rust_macro` |
| SHACL 0 reject | ✅ |
| 性能 | 中位数 ≤ 80ms / 文件 |

### v1.2.0-mvp（W16）

- ✅ 上面两项全过
- ✅ Worker feature flag 灰度（默认 off → on 切换无回归）
- ✅ 双家 codex + agy review PASS
- ✅ v1.2.0-mvp tag

---

## 6. 风险 + 缓解（细化）

| 风险 | 缓解 |
|---|---|
| JDT 启动慢（首次 30s）| LSP 进程预热 + 持久化 workspace；docker compose 改 hot start |
| rust-analyzer macro 处理 limit | 容忍 macro 内为黑盒；标 `provenance=heuristic_rust_macro_blackbox` |
| LSP 协议升级不兼容 | 锁定 jdt.ls 1.x / rust-analyzer 0.4.x；CI test 锁版本 |
| Java VM 内存爆炸 | 启 JDT 限 -Xmx512m；Worker 监控 OOMKill |
| 多语言项目混合 | 按文件后缀路由到对应 analyzer；不混用 |
| codex 双模型 spike 实施差异大 | Claude 选优；不行 Claude 主写 |
| 12-16 周周期内 v1.1 sprint 任何 bug fix | hotfix 走 main / v1.2 双合 |

---

## 7. 后续：tree-sitter 融合（v1.3+ 预留）

用户提到"语义 + tree-sitter 融合"是后续话题。本 sprint 仅做：
- 保留 `pkg/analyzer/treesitter/{java,rust}.go` 不删
- 通过 registry feature flag 切换或 fallback
- v1.2 末写一个简短 reflection doc，记录"哪些场景 tree-sitter 更快/更稳"，给 v1.3 融合设计提供 baseline

不在 v1.2 sprint 内做融合实施。

---

## 8. 与 v1.1 sprint 并行关系

- v1.1 W4 MVP demo + W8 P1 gate 验收：user 协作执行（demo 录、tag、MCP 客户端实测）
- v1.2 W1+ 启动 ADR + spike：Claude / Codex 推进，不依赖 user 协作（除 ADR 审批）

两个 sprint 在 main 上并行 commit；分支策略：
- v1.1 hotfix：直接合 main
- v1.2 新功能：按 worktree feature 分支策略（同 v1.1 sprint）

main 始终保持可发布状态。
