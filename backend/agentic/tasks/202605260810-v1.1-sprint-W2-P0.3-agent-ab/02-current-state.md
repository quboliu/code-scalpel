# 02-现状分析：agent A/B 跑前现状

> task-id：202605260810-v1.1-sprint-W2-P0.3-agent-ab
> main HEAD：`dadcf8c`

---

## 1. 已落地

| 项 | 文件 | 状态 |
|---|---|---|
| Graph-first prompt | `pkg/agent/prompts/graph_first.md` + `system_prompt.go` | ✅（W1 P0.1 段位置已在 Workflow ↔ ToolUsage）|
| Eval harness | `scripts/agent-eval/run.sh` + `compare.py` + `test/smoke-test.sh` | ✅（W1 fix 后 stderr + None 兼容）|
| Fixtures | `scripts/agent-eval/fixtures.yaml` | ✅ 3 × 3 |
| Smoke 通 | mock mode | ✅ |

## 2. 未做

| 项 | 描述 |
|---|---|
| 真实 A/B 跑 18 个 run | 依赖部署 + LLM key |
| compare.py 出报告 | 跑完后立即 |
| token 用量下降量化 | 验收门槛 ≥ 20% |
| 报告落盘 | docs/engineering/agent-ab-2026-05-26.md |

## 3. 依赖

- Server 起着（docker-compose / 本机 dev）
- LLM key（用户 .api_key 文件 / 环境变量）
- gin demo 项目已 seed 到 CS 数据库（W1 seed-gin 已自动化）

## 4. mock 跑 vs 真跑

- mock 跑（`scripts/agent-eval/test/smoke-test.sh`）：仅证流程通；不消耗 token；无可靠 token 用量数据
- 真跑：消耗 token；产生真实 baseline vs with-feature 数据；可量化

W2 P0.3 必须**真跑**，不能 mock。
