# 01-需求分析：W7 · nightly perf CI 接入 + per-request agent A/B

> task-id：202605260850-v1.1-sprint-W7-nightly-perf
> 级别：A
> 上游：kickoff §3 W7 P0.4 完整 fixture + nightly CI

---

## 1. 背景

W3 G4 已完成手动 baseline 跑 + slo.yaml 反算。W7 任务把这套流程**自动化** + 解决 backlog §1.3 P1（per-request graph_first toggle，让 A/B 真跑不需 server restart）。

## 2. 目标

1. **Per-request `graph_first_disabled` toggle**（backlog §1.3）：把 W2 的 process-level env var 升级为 PromptContext.Options per-request 字段，可通过 `AskRequest.options` API 切换 baseline vs feature
2. **nightly.sh 一键脚本**：在 host 上 cron / systemd timer 起，跑 bench-worker / bench-neo4j / k6 + ingest 到 benchmark_runs
3. **agent A/B 节段** (`bash nightly.sh agent-ab`)：用 W7-1 的 per-request toggle，同一 server 进程发 baseline + feature 两组 ask 请求

## 3. 非目标

- 不接 GH Actions workflow（user 本机 cron 优先；GH workflow 留待 v1.2 user 决定）
- 不做 agent A/B 完整量化分析（W8 P1 gate 时跑完整 fixture × 3 question × 3 runs × 2 arm 套）
- 不切 PR-gate fail-on-regression（W8 任务）

## 4. 输入输出

| 输入 |
|---|
| W2 P0.4 bench binaries + benchmark_runs schema |
| W3 G4 ingest_baseline.py + derive_slo.py |
| pkg/agent/system_prompt.go env toggle (W2 commit acd4369) |
| docker-compose stack（已起）|

| 输出 |
|---|
| `pkg/agent/system_prompt.go` PromptContext.Options + per-request toggle |
| `pkg/agent/loop.go` 2 处 PromptContext 构造接 options 整体 |
| `scripts/perf/nightly.sh` 一键脚本 |
| 单测 `TestSystemPromptBuilder_GraphFirstDisabledByOption` |

## 5. 验收

- ✅ per-request toggle 单测过
- ✅ 整 agent pkg test 全过
- ✅ nightly.sh syntax + 工具 args 通
- ✅ 真跑 `bash nightly.sh worker` 入 1 行 benchmark_runs
- ⏳ 真跑 `bash nightly.sh agent-ab` 量化 baseline vs feature token（推 W8）
- ⏳ cron / systemd timer 接入（用户协作）
