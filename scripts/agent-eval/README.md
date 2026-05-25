# scripts/agent-eval/ 使用说明（最小版 P0.4a）

本目录提供 Code Scalpel Agent 的最小 A/B benchmark 工具，用于验证 retrieval / prompt / MCP / synthesized 改动前后的行为差异。它不是通用压力测试工具，而是一次性对比实验套件。

## 适用场景

- 新增或修改 agent 相关机制（如 retrieval、prompt、MCP tool 选择、合成输出路径）时的回归验证
- 需要比较 `baseline` 与 `with-feature-X` 两条实验臂的指标差异时
- nightly / 手动 label 触发，作为单次实验输入，给团队决策提供数据依据

## 不适用场景（非默认触发）

- 仅基础设施改造（例如项目导入、底层初始化、非 agent 流程改动）不要求强制 A/B
- 没有实际改动 agent 质量/效率链路的 PR 不建议触发
- 仅做本地联调时，优先用现有 CLI / unit / integration 验收，避免每次 PR 都跑 LLM benchmark

**Codex 风险反馈（固定策略）：**
**只有触达 `retrieval / prompt / MCP / synthesized` 相关改动才必须跑 benchmark。**
这条规则用于避免 benchmark 被用作“所有 PR 的硬 gate”。

> 注意：benchmark 是 nightly 或手动 label 才触发，不应默认每次 PR 执行。

## 目录

- `fixtures.yaml`：fixture 与问题清单（每个 fixture 至少 3 个问题）
- `run.sh`：运行一次 A 或 B 臂，产出 JSON run 文件
- `compare.py`：对比两臂结果，输出 Markdown 指标报告
- `runs/`：每次运行输出文件目录

## 快速用法

```bash
cd scripts/agent-eval

# 运行 1 个问题 baseline 臂（默认 RUNS=2，可通过环境变量覆盖）
RUNS=2 ./run.sh gin-v1.10.0 gin-onboarding-01 baseline

# 运行 A/B 2 条臂
RUNS=2 ./run.sh gin-v1.10.0 gin-onboarding-01 baseline
RUNS=2 ./run.sh gin-v1.10.0 gin-onboarding-01 with-feature-X

# 对比 baseline 与 with-feature-X
python3 compare.py --arm-a baseline --arm-b with-feature-X \
  runs/*gin-v1.10.0*gin-onboarding-01*baseline*.json \
  runs/*gin-v1.10.0*gin-onboarding-01*with-feature-X*.json
```

## 运行参数

- `./run.sh <fixture_id> <question_id> <arm>`
  - `fixture_id`：对应 `fixtures.yaml` 中的 `fixtures[].id`
  - `question_id`：对应问题 `id`
  - `arm`：如 `baseline` / `with-feature-X`
- 环境变量
  - `RUNS`（默认 2）
  - `CODE_SCALPEL_API_BASE`（默认 `http://localhost:8080/api/v1`）
  - `CODE_SCALPEL_EMAIL` / `CODE_SCALPEL_PASSWORD`（登录用）
  - `CODE_SCALPEL_TOKEN`（可直接注入，不走登录）
  - `LLM_PROVIDER`（deepseek/openai/anthropic，默认 deepseek）
  - `AGENT_EVAL_RUNS_DIR`（输出目录，默认 `scripts/agent-eval/runs`）
  - `AGENT_EVAL_MOCK`（设为 `1` 时跳过真实 API）

## 指标定义

每次运行记录：

- `tokens`：`total_prompt_tokens + total_completion_tokens`（优先使用 session 返回；如不存在则降级）
- `wall_clock`：`wall_clock_ms / 1000` 秒
- `tool_calls`：`total_tool_calls`
- `cost`：按 provider 粗估（通过 provider 定价配置计算）

成本计费只做趋势观察，不作为绝对账单依据。默认价目为可覆盖参数，按环境变量覆盖。

### 价格配置（可覆盖）

- DeepSeek：
  - `DEEPSEEK_PRICE_INPUT_PER_1K`
  - `DEEPSEEK_PRICE_OUTPUT_PER_1K`
- OpenAI：
  - `OPENAI_PRICE_INPUT_PER_1K`
  - `OPENAI_PRICE_OUTPUT_PER_1K`
- Anthropic：
  - `ANTHROPIC_PRICE_INPUT_PER_1K`
  - `ANTHROPIC_PRICE_OUTPUT_PER_1K`

示例：

```bash
LLM_PROVIDER=anthropic \
ANTHROPIC_PRICE_INPUT_PER_1K=0.003 \
ANTHROPIC_PRICE_OUTPUT_PER_1K=0.015 \
./run.sh gin-v1.10.0 gin-onboarding-01 with-feature-X
```

## 结果目录

- 输出文件：`runs/<fixture>-<question>-<arm>-<timestamp>-run<idx>.json`
- `compare.py` 支持直接比对两臂 JSON 并输出 markdown 报表：
  - `tokens` 中位数 + p95
  - `wall_clock` 中位数 + p95
  - `tool_calls` 中位数 + p95
  - 关键词命中率（粗判 accuracy）

### 最小 Smoke test

```bash
bash scripts/agent-eval/test/smoke-test.sh
```

Smoke test 使用 `AGENT_EVAL_MOCK=1`，验证 `run.sh` 与 `compare.py` 的联动，不触达真实 LLM/provider。
