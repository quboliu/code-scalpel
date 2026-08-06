# 05 交付与恢复上下文

## 文档信息

- Task ID：`202607121004-agent-contextmanager-deepening`
- 日期：2026-07-12
- 状态：已闭环；Q1–Q5、Implementation、验证与 backend 容器部署完成

## 已完成

- 用户选择 Agent contextmanager，并授权推送两仓既有安全提交；两仓完整 pre-push gate 与 push 均成功。
- 重建三套上下文 Interface、所有 surface、provider Adapter、ConversationStore 与 round call graph。
- 以运行产物复现 Snip orphan、legacy summary orphan、corrupt-row orphan、首轮 budget blind spot、cross-session state、reactive no-op 与 production tail-boundary recent loss。
- 建立 CM-01 至 CM-12 contract matrix。
- 比较三种 Interface 形状，推荐 per-run `ContextSession` lifecycle owner。
- 拉取并确认官方 Codex `main` HEAD `9e552e9d15ba52bed7077d5357f3e18e330f8f38`，证明其以 90% 上限、pre-turn/mid-turn 自动 compaction 为主路。
- 用户确认自动压缩优先与同 run 一次 reactive recovery，并要求开始实施。
- consumer 只保留 `ContextManager.Open` 与 `ContextSession.Record/Prepare` Interface；production Adapter 集中完整 Prompt 预算、whole-turn validator、refetchable projection、summary、per-run recovery/breaker 与 CAS journal。
- ConversationStore 以 transaction + expected leaf CAS 实现 raw append 与 `[boundary] -> recent` replacement；冲突 reload 后返回 typed error，不重放 tool。
- 未完成尾 turn 分支隔离，中段损坏 fail-closed；durable message 只允许从 user 消息去掉短暂 image，tool topology/raw payload 必须同构。
- 旧 Snip/Micro/Truncate/ContextWindowManager、落库前 ToolResultManager preview 及重复 closure wiring 已删除，总变更以删除为主。
- race、全仓 test、`make gate`、真实 deployed Agent tool/replay 与 DB raw pairing 对账均通过。
- 主实现 `ccb5359`、门禁账本 `4d121d7` 与交付收口 `5270058` 已推送至 `origin/main`。

## 最终 Module 形状

由 `ContextSession` 拥有加载、raw trajectory record、完整 Prompt envelope 投影、per-run budget/breaker、boundary CAS 与 reactive recovery。AgentLoop 只按 `Open -> Record -> Prepare -> Produce -> Record` 使用它；policy、HistoryPort、summarizer 与 token counter Adapter 留在 Implementation 内。

## 已知限制

- cutover 前已被 preview 覆盖的旧 row 无法逆向恢复；保留原状作为历史诊断，不伪造 raw。
- 子 Agent 已继承 ContextManager 与 runtime authorization dependencies，但仍用独立 in-memory trajectory；在 sidechain 拥有独立 leaf CAS 语义前，不让它改写主 Conversation 可见 leaf。

## 恢复方式

读取 `CONTEXT.md`、`03-design.md`、`04-verification.md` 与 `pkg/agent/contextmanager/session.go`。任何后续政策变更必须继续经过 `ContextSession` Interface 契约，不得在 AgentLoop 重建第二条压缩链。

## 回滚

无 schema 破坏，可回退 production wiring 到 non-durable ContextManager Adapter；但绝不恢复已证实会制造 orphan 的 Snip/Micro/Truncate 或落库前 preview 路径。已落库 boundary branch 与 raw rows 均可保留，无需数据回滚。
