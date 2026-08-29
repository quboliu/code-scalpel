# 06 架构深化 Grilling 记录

## 顺序

用户已锁定按 1→7 逐个探索。每个候选都先冻结范围和不变式，再比较 Interface，最后回写 CONTEXT／ADR 与保留测试；前一项未闭环时不开始后一项。

## #1 Unified Agent stream 语义投影 Module

### 直接事实

- `frontend/src/lib/sse.ts` 已是有 Depth 的 framing Module，但其 Interface 停在 `event: string` 与 `data: unknown`。
- backend `agent.Event` 同样是 `Type string + Data any`；当前 Agent Harness 至少 emit 18 种 event 名，payload 只有少数是命名类型。
- `frontend/src/lib/types/agent.ts` 已声明多种 event data 和 `AgentStreamState`，但 Cody／Task 的真实 reducer 没有消费它；相关 ExecutionTimeline 也没有生产调用端。
- live failure 用 `error + {error_message}`；already-terminal failure／cancel 却用 `session_done + {status, error_message}`。两个 Cody reducer 读 `data.error`，并把所有 `session_done` 无条件投影为 `done`。
- Draw 与 Graph 都直接消费 `agent.Event` 并投影自己的 vocabulary，是真实 Adapter。
- Studio Edit 不消费 `agent.Event`，而是独立 `generation.ChatStreamEvent`；强行归入会扩大 Interface 并损害 Depth。

### Accepted 约束

- ADR 0016 已冻结“一个流式 tool-use 循环，每个 workface 保留自己的 UI 与 Adapter”。
- 不得将 Draw／Graph 特有投影压成通用 event，也不得借重构降级已有 source、panel、tool 及 terminal 行为。
- live 与 already-terminal replay 必须对同一会话结果产生同一语义投影。
- framing 与 semantic projection 是两层 Module；本候选不重写 framing。

### 决策树 Q1：Module 范围

```text
agent.Event（canonical）
          |
          v
Agent Harness semantic projection Module
          |-- Agent/Cody raw-stream Adapter
          |-- Draw vocabulary Adapter
          `-- Graph vocabulary Adapter

generation.ChatStreamEvent --> Studio Edit projection（本 Module 之外）
```

- **A（推荐）**：以 Agent Harness semantic projection 为核心范围。Agent／Cody 消费 canonical semantic event，Draw／Graph 作投影 Adapter，Studio Edit 留在外部。
- **B**：只收敛 frontend Agent／Cody decoder；变更小，但 backend `Data any`、live／replay 分裂及 Draw／Graph 重复仍在。
- **C**：统一所有 stream，包括 Studio Edit；覆盖最广，但会把 Agent Harness 与 generation stream 的不同语义暴露到同一 Interface，Module 反而 shallow。

**当前状态**：等待用户决定 Q1；名称与范围尚未冻结，因此未写入 CONTEXT。
