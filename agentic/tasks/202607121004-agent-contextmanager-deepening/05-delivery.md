# 05 交付与恢复上下文

## 文档信息

- Task ID：`202607121004-agent-contextmanager-deepening`
- 日期：2026-07-12
- 状态：未闭环，Q1-Q3 已确认；Q4 因遗漏自动压缩而重开，已完成官方 Codex HEAD 对照；用户完成设计确认前不改产品 Go 文件

## 已完成

- 用户选择 Agent contextmanager，并授权推送两仓既有安全提交；两仓完整 pre-push gate 与 push 均成功。
- 重建三套上下文 Interface、所有 surface、provider Adapter、ConversationStore 与 round call graph。
- 以运行产物复现 Snip orphan、legacy summary orphan、corrupt-row orphan、首轮 budget blind spot、cross-session state、reactive no-op 与 production tail-boundary recent loss。
- 建立 CM-01 至 CM-12 contract matrix。
- 比较三种 Interface 形状，推荐 per-run `ContextSession` lifecycle owner。
- 拉取并确认官方 Codex `main` HEAD `9e552e9d15ba52bed7077d5357f3e18e330f8f38`，证明其以 90% 上限、pre-turn/mid-turn 自动 compaction 为主路。

## 关键决策建议

推荐由 `ContextSession` 拥有加载、raw trajectory record、完整 Prompt envelope 投影、per-run budget/breaker、boundary CAS 与 reactive recovery。AgentLoop 只按 `Open -> Record -> Prepare -> Produce -> Record` 使用它；`ContextPlan`、policy 与 external Adapter 留在 Implementation 内。

## 未完成与阻塞点

- Q1 已确认：contextmanager Seam 拥有完整 trajectory lifecycle。
- Q2 已确认：隔离不完整尾 turn，中段损坏 fail-closed，不伪造 result 或重放 tool。
- Q3 已确认：raw trajectory 完整保存，仅 `refetchable` 成功 result 可在 Prompt projection 中减量。
- 等待用户重新回答 Q4：是否采用“自动压缩优先，同 run 一次 reactive recovery，typed error 最终兜底”。
- 后续仍需确认旧 preview 历史策略。
- 未创建产品红测或实施重构，符合“设计确认前零抢跑”。

## 恢复方式

读取 `01-requirements.md`、`02-current-state.md`、`03-design.md`、`04-verification.md`、`evidence/contextmanager-contracts.md` 及 `evidence/codex-compaction-test-audit.md`，从重开后的 Q4 继续 grilling。

## 回滚

本轮仅新增任务文档与无副作用证据程序；回滚只需删除本任务目录。没有产品源码、数据、配置或部署变化。
