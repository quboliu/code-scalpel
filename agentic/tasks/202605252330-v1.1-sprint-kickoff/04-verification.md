# 04-验证：v1.1 sprint kickoff gate + 各 milestone 验证

> task-id：202605252330-v1.1-sprint-kickoff
> 本 task 验证范围：仅 kickoff gate（sprint 启动条件）；sprint 各 gate 验证留 sub-task

---

## 1. kickoff gate 验证

| 项 | 验证方式 | 状态 |
|---|---|---|
| 上游 P0 foundation task 闭环 | `agentic/tasks/202605251153-v1.1-p0-foundation/05-delivery.md` ✅ | ✅ |
| 上游 P0 blocker fix task 闭环 | `agentic/tasks/202605252300-v1.1-p0-blocker-fix/05-delivery.md` ✅ | ✅ |
| 双家 r4 review PASS | `appendix/codex-r4.log` + `appendix/agy-r4.log`（上游 task）| ✅ |
| main HEAD 干净 | `git status -s` 仅 ?? 文件（task 内文档 + 系统文件，无 modified）| ✅ |
| 11 个旧 worktree 清理 | `git worktree list` 仅 main | ✅ |
| 11 个旧分支删除 | `git branch` 仅 main | ✅ |
| 本 kickoff task 5 文档落盘 | 01/02/03/04/05 + commands.md | ⏳（本 commit 后达成）|
| 用户对 W1 派单方案拍板 | 03-design.md §2.1 + §7 | ⏳ |

---

## 2. Sprint 各 gate 的验证清单（本 task 不执行，留 sub-task 落实）

### 2.1 MVP gate（W4 末）

| 子项 | 验证 |
|---|---|
| 4 主线 e2e 跑通 | gin demo 跑完整链路 |
| v1.0 兼容性回归 | 关 feature flag 与 v1.0 等价 |
| 性能下降 ≤ 5% | benchmark_runs 数据对比 |
| token 用量下降 ≥ 20% | A/B harness 数据 |
| 18 项 v1.1 metric 接入 + grafana 可视 | dashboard 截图 |
| MVP demo 5 分钟视频 | 用户签字 |

### 2.2 P1 gate（W8 末）

| 子项 | 验证 |
|---|---|
| MCP playbook 接入 + 客户端实测 token 用量下降 | 实测对比 |
| Synthesized edges 全标 provenance | 数据库扫描确认 |
| Nightly CI fixture × 3 question × 3 跑稳定 | 7 天数据 |
| 趋势仪表盘上线 + 告警规则 | 验收会 |

### 2.3 Optional gate（W12-W16 视情况）

| 子项 | 验证 |
|---|---|
| P2.1 Java/Rust analyzer 真矩阵 | analyzer 跑 demo Java/Rust 项目 |
| P2.2 PARTIAL_UPDATE 设计立项 | ADR-0006 起草 |
| P2.3 二级 ontology layer 决策 | 综合判断 |

---

## 3. 复审计划

- 每 gate 前一次 codex + agy 双家小段复审
- 范围严格限定本 gate 涉及的代码/ADR 改动
- 双家 PASS 后才进下一 gate

---

> **本 task 仅负责 kickoff gate 验证**。Sprint 各 gate 的实测验证留各 sub-task 落实。
