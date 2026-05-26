# Code review 任务：v1.1 P0 C3 - 性能压测体系设计

你是独立的资深 reviewer。请评审以下 v1.1 P0.4b 性能压测体系 5 份设计文档。Codex 已经评审过两轮，指出 0002 的 k6 demo 实际跑不起来、0005 的 13 个 v1.1 新增指标没真的进 `pkg/metrics`，请你**独立给出意见**。

## 背景

Code Scalpel v1.1 P0.4b 要建立完整性能压测体系（不只是 agent benchmark）：
- API 压测（k6）
- Worker 关键路径吞吐基准
- Neo4j 查询基准（Go bench binary）
- 60 个 Prometheus 指标规范（13 个 v1.1 新增）
- 6 类压测分类 + 触发时机

## 要 review 的文件

请用文件读取工具读这些文件（仓库根目录 `/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel`）：

1. `docs/engineering/perf/0001-perf-benchmark-overview.md`（301 行）—— 6 类压测 + 触发时机
2. `docs/engineering/perf/0002-api-loadtest.md`（469 行）—— k6 方案 + 完整脚本 demo
3. `docs/engineering/perf/0003-worker-throughput-benchmark.md`（382 行）—— Worker 关键路径基准
4. `docs/engineering/perf/0004-neo4j-query-benchmark.md`（440 行）—— 含 Go bench binary 范式
5. `docs/engineering/perf/0005-metrics-catalog.md`（462 行）—— 60 个 Prometheus 指标规范 + 13 个 v1.1 新增

并查 `pkg/metrics/` 目录看实际定义了哪些指标，与 0005 的 13 个 v1.1 新增项做对比。

## 评审要求

### 必查（blocker 候选）
1. **0002 k6 demo 可跑性**：脚本是否能 `k6 run` 直接跑？scenarios / thresholds 语法是否正确？是否引用了不存在的 metric？
2. **0005 metrics catalog 真实性**：60 个指标里，已存在指标是否真的在 `pkg/metrics/` 注册了？13 个 v1.1 新增项是否标注得很清楚（不会让 PR reviewer 误以为已经存在）？是否给了 v1.1 sprint 中具体哪个任务负责落地？
3. **SLO 数值合理性**：API p95 < 500ms / Neo4j 单跳 < 100ms / 聚合 < 2s —— 这些数值有基线数据支撑还是拍脑袋？
4. **0001 触发时机可执行性**：6 类压测的触发方式（PR / nightly / release）是否每条都有真实的 CI / 脚本 / 手动流程落地路径？
5. **0003 / 0004 与现有 codebase 接口一致性**：Worker 关键路径 / Neo4j 查询基准是否真的对应到 `pkg/worker/worker.go` 的真实函数 / `pkg/graph/neo4j/client.go` 的真实查询？

### 应查（nit）
- 文档语言（必须是新加坡中文）
- 指标命名规范一致性（按 Prometheus 约定 `_total` / `_seconds`）
- 是否考虑了 cardinality（label 组合爆炸）
- 数据规模 baseline（fixture 项目规模够不够）
- 报警规则示例

### 不查
- 是否符合 v1.1 指导书大方向（已对齐）
- 是否值得做 P0（已决定）

## 输出格式

```markdown
## Agy r3 review · 段 4 C3（perf 体系）

### 总体评级
[Production ready / Approve with notes / Needs revision before kickoff]

### Blocker（kickoff 前必修）
1. [文件:行号 / 章节号] 问题描述 + 建议修法
...

### Nit（建议但非阻塞）
1. ...

### 与 Codex 的差异
（如有独立见解明确指出）
```

请独立、严格、不绕弯。