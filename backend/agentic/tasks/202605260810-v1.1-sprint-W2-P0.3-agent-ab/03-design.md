# 03-方案设计：agent A/B 跑流程

> task-id：202605260810-v1.1-sprint-W2-P0.3-agent-ab

---

## 1. 总策略：Claude 主导跑，无 codex 双模型

W2 P0.3 不涉及代码改动（W1 已完代码），主要是**实测跑 + 报告落**。Claude 端跑脚本 + 收集数据 + 写报告。

## 2. 跑流程

### 2.1 前置准备

1. 起 docker-compose stack（Postgres + Neo4j + MinIO + Server + Web）
2. 用户提供 LLM key（如 `.api_key` 文件或 `CS_OPENAI_API_KEY` env var）
3. 确保 gin demo + spring-boot-demo + express demo seed 完成

### 2.2 跑 A/B

```bash
cd scripts/agent-eval/

# Baseline arm：禁用 graph_first 段（需 prompt flag 或 env override，或临时改 system_prompt.go 注释掉）
# Feature arm：默认 graph_first 段 on

# 用法（按 run.sh --help）
bash run.sh \
  --arm baseline \
  --fixtures fixtures.yaml \
  --runs 3 \
  --output-dir runs/baseline-2026-05-26/

bash run.sh \
  --arm with-graph-first \
  --fixtures fixtures.yaml \
  --runs 3 \
  --output-dir runs/with-graph-first-2026-05-26/

# 比较
python3 compare.py \
  --baseline runs/baseline-2026-05-26/*.json \
  --feature  runs/with-graph-first-2026-05-26/*.json \
  --output  docs/engineering/agent-ab-2026-05-26.md
```

### 2.3 baseline arm 实施细节

graph_first 段当前 always-on。要 toggle off：
- 选项 A：临时改 `pkg/agent/system_prompt.go` 注释掉 SectionGraphFirst 入注册（不推荐：影响代码 base）
- 选项 B：env var `CS_AGENT_GRAPH_FIRST_DISABLED=true` 在 SystemPromptBuilder 检查（**首选**：W2 加 minor 改动）
- 选项 C：编译两个 server binary（spike-test 用，不推荐）

**选 B**：加 ~5 行 env var 检查到 system_prompt.go。这是 W2 P0.3 唯一代码改动。

## 3. 报告结构

`docs/engineering/agent-ab-2026-05-26.md`：

```markdown
# Agent A/B 报告 · 2026-05-26

## 1. 设置
- Arms: baseline (graph_first off) vs feature (graph_first on)
- Fixtures: gin / spring-boot-demo / express (3 项目)
- Questions: 每项目 3 question (9 total)
- Runs: 每 fixture/question/arm 3 次（共 54 runs）
- LLM provider/model: <从 env 读>

## 2. 主要指标

| 指标 | baseline 中位数 | feature 中位数 | 下降比例 |
|---|---|---|---|
| tokens 总数 | X | Y | -Z% |
| wall_clock 秒 | X | Y | -Z% |
| tool_calls 次数 | X | Y | -Z% |
| 关键词命中率 | X% | Y% | +Z% |

## 3. 验收结论
- token 下降 ≥ 20%：✅/❌
- 关键词命中率不退化：✅/❌

## 4. 原始数据
（runs/ 目录索引）
```

## 4. 与 W3 关系

W3 任务把"baseline 数据 + slo.yaml + grafana 仪表盘"接通；W2 P0.3 仅做"一次性 A/B 跑 + 报告"。

## 5. 风险

| 风险 | 缓解 |
|---|---|
| LLM key 不可用 | 用户协作；如不通则 task 标"部分完成 W3 接续" |
| token 下降不达 20% | 报告记真实数 + 起 issue 调 graph_first prompt（不本 task 修）|
| 跑过程出错（API 限流 / 网络）| run.sh 已有 retry；报告里记 retry 次数 |
| 部分实验臂 token=None | compare.py 已加 None 兼容（W4 fix）|
