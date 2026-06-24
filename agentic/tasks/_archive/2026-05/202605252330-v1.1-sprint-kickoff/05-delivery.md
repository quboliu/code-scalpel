# 05-交付总结与闭环：v1.1 sprint kickoff

> task-id：202605252330-v1.1-sprint-kickoff
> 状态：⏳ kickoff 文档完成，等用户确认 W1 派单方案

---

## 当前进度

| 项 | 状态 |
|---|---|
| 01-requirements.md | ✅ 完成 |
| 02-current-state.md（现状 + 上游引用）| ✅ 完成 |
| 03-design.md（sprint 三段式 + W1-W4 详细 + W5-W16 概览 + 角色分工 + W1 派单方案）| ✅ 完成 |
| 04-verification.md（kickoff gate 验证 + sprint 各 gate 留 sub-task）| ✅ 完成 |
| 05-delivery.md（本文档）| ✅ 完成 |
| commands.md | ✅ 完成 |
| 11 个旧 worktree 清理 + 分支删除 | ✅ 完成 |
| 主仓 commit task 文档 | ⏳ 待 commit |
| 用户对 W1 派单方案拍板 | ⏳ |
| 启动 W1 (P0.1 + P0.2 sub-task) | ⏳ 用户确认后 |

---

## kickoff 阶段交付摘要

### Sprint 范围（三段式 gate）

| Gate | 周数 | 内容 |
|---|---|---|
| MVP | W1-W4 | 4 主线 minimum viable（P0.1 词表 + P0.2 增量 + P0.3 graph-first + P0.4 benchmark）|
| P1 | W5-W8 | 完整 v1.1（MCP playbook + synthesized edges + nightly CI）|
| Optional | W9-W16 | 视优先级延后（P2.1 Java/Rust 矩阵 + P2.2 PARTIAL_UPDATE 立项 + P2.3 ontology layer）|

### W1 详细 milestone

W1 仅启 P0.1 + P0.2（基建优先），W2 再启 P0.3 + P0.4。详见 [03-design.md](./03-design.md) §2.1。

### 角色分工

| 角色 | 主任务类型 |
|---|---|
| Human (User) | 范围决策 / kickoff approval / 验收 |
| Claude | 设计 / ADR / 跨 worktree 编排 / 合并 |
| Codex spark | 代码 / 单测 / 重构 |
| Agy | 每 gate 前独立 review |

---

## Sub-task 索引（W1 启动时建）

W1 启动时立即建：
- `<W1-date>-v1.1-sprint-P0.1-vocab-integration/`
- `<W1-date>-v1.1-sprint-P0.2-fingerprint-baseline/`

W2 启动时再建 P0.3 + P0.4 sub-task。

---

## 待用户拍板项

| 问题 | 默认假设 | 决策点 |
|---|---|---|
| sprint 人天预算 | 用户全职 + 代理协作，MVP gate 4 周 | ✅ / 调整 |
| Codex spark 用量预算 | 每周 ~3-5 worktree | Anthropic 限额 |
| Agy review 频率 | 每 gate 前一次（共 3 次）| ✅ / 加频率 |
| 是否发 RC tag | v1.1.0-rc.1 / -mvp / -p1 / 1.1.0 | ✅ / 取消 |

---

## 下一步

1. ⏳ 主仓 commit 本 task 6 文档
2. ⏳ 用户对 03-design.md §2.1 W1 派单方案拍板
3. ⏳ Claude 建 P0.1 + P0.2 sub-task 文档
4. ⏳ Claude 创建 2 个 worktree
5. ⏳ Codex spark 派 W1.P0.1 + W1.P0.2 任务到 background
6. ⏳ Claude 同步跑 ADR-0003 Go 列填充 + 历史扫描报告
7. ⏳ W1 末 verify + merge + W1 收尾

---

## 备注

- v1.1 sprint kickoff 是 v1.1 整体最重要的转折点：从"设计就绪"到"实施进行中"
- 双家 r4 review PASS 已经是非常强的 kickoff 信号（codex r4 14/14 ✅，agy r4 15/15 ✅）
- 本 task 不实施代码，仅落盘对齐文档
- Sprint 全程预期：12-16 周，目标 v1.1 ship
