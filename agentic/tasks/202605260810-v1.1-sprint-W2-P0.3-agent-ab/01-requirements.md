# 01-需求分析：W2 · P0.3 agent A/B fixture 实测

> task-id：202605260810-v1.1-sprint-W2-P0.3-agent-ab
> 上游：kickoff §2.2 W2 P0.3

---

## 1. 背景

W1 P0.3 已经把 graph-first 段接入 system prompt（W4 fix 后 SectionGraphFirst 在 Workflow ↔ ToolUsage 之间），eval harness (`scripts/agent-eval/*`) 也已完整。但**真实 A/B 跑还没做**——验收门槛是 "token 用量下降 ≥ 20%"，必须实测。

## 2. 目标

- 用 `scripts/agent-eval/run.sh` 跑 3 fixture × 3 question × 2 arm (baseline / with-graph-first)
- 用 `compare.py` 出比较报告（中位数 / p95 / 关键词命中率）
- 量化：with-graph-first vs baseline 的 token 用量下降比例（目标 ≥ 20%）
- 落盘报告到 `docs/engineering/agent-ab-2026-05-26.md`

## 3. 非目标

- 不改 eval harness 实施（W1 已完）
- 不改 graph-first prompt（W1 已注入）
- 不接 nightly CI（W7 任务）

## 4. 输入输出

| 输入 | 用途 |
|---|---|
| `scripts/agent-eval/run.sh` | A/B 跑脚本 |
| `scripts/agent-eval/compare.py` | 比较 |
| `scripts/agent-eval/fixtures.yaml` | 3 fixture × 3 question |
| 真实部署 (Server + LLM provider key) | 跑 LLM 调用 |

| 输出 |
|---|
| `docs/engineering/agent-ab-2026-05-26.md` 报告 |
| `runs/baseline-*.json` + `runs/with-graph-first-*.json` 原始数据 |

## 5. 约束

- 真实部署依赖（用户 LLM key 或 mock）
- A/B 跑必须用同样的 fixture + 同样的 prompt → 仅 graph_first 段差异
- 报告必须有原始 JSON 数据可复现

## 6. 风险

| 风险 | 缓解 |
|---|---|
| 部署/LLM key 不可用 → A/B 跑不了 | mock mode 跑 smoke 至少证流程通；真数据待用户协作 |
| token 用量下降未达 20% | 报告记真实数；如低于 20%，进 issue 调 graph_first prompt（W3 任务）|
| 报告样本量太少（3×3=9 不够稳）| 记录 → 留 W7 nightly CI 跑更大样本 |

## 7. 验收

- ✅ smoke test mock mode 跑通（已 W1 验过）
- ⏳ 真实跑 3 × 3 × 2 = 18 个 run
- ⏳ compare.py 输出报告
- ⏳ token 下降 % 量化（目标 ≥ 20%）
- ⏳ 报告 commit 到 docs/engineering/
