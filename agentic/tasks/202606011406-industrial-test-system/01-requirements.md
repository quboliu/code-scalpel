# 01 需求分析 — 工业级测试体系构建

- task-id: `202606011406-industrial-test-system`
- 级别: **P**（涉及 CI 闸门、部署冒烟脚本、可能触及数据库迁移测试；按高风险改动附加要求处理）
- 发起人: 用户（quboliu）
- 主持人: Claude（Opus 4.8），负责出议题、主持三方 grill、把关产出
- 协作方: codex（gpt-5.5）/ agy / claude subagent — 每个设计决策须三方达成共识

## 背景

项目 Code Scalpel（多语言语义分析 + 文档/图表创作 + agent 平台）已有相当成熟的测试底子，但仍是「一堆还不错的测试」，缺一个有明确哲学、有闸门、有项目专用工具的**体系**。用户要求把它升级到工业级质量保障水平，并能支撑后续功能迭代与重构。

### 现状盘点（已核实）

- Go 测试 117 个 `*_test.go`（analyzer 34 / agent 28 / api 18 / worker 6 / graph 5 …），74 处 `t.Run` 表驱动，5 个 `//go:build integration`
- 28 个 Go benchmark + 四层性能体系（unit bench → k6 压测 → 集成 → 容量/soak），落在 `docs/perf/benchmarks/`，Makefile 有完整 `bench-*` / `capacity-*` target
- 前端 14 个 Vitest 测试；CI（`ci.yml`）：go-lint、`-race` go-test（覆盖率 10% 仅 warning）、agent-eval、go-build、frontend-check
- 自研 agent-eval 框架 `tests/agent_evals/`
- 已成文调试纪律 `docs/engineering/debugging.md`（症状级证据、两次失败停手）
- **窟窿**：`pkg/ir` 三文件零测试；Rust/Python/TS worker 几乎无专门测试；覆盖率门形同虚设；无 Playwright e2e；**核心产物（语义图谱）无正确性判定体系**；无 fuzz/property；未用 testify

## 目标

构建一套覆盖单元 / 集成 / e2e / 性能 / 语义正确性 / agent 评测的工业级测试体系，使项目达到可用性、可靠性、质量的工业级标准，并能：
- 支撑 AI agent 与人类放手重构而不引入静默回归（无畏重构）
- 对核心产物（IR / Neo4j 图谱）提供可持续的正确性保障机制
- 必要时开发项目专用测试工具

## 非目标

- 不追求「测试体系作为简历展示品」的表面广度（用户明确否决）
- 不追求一夜全覆盖；按失效模式优先级分批落地
- 本期不强求「证明图谱绝对正确」（无 ground truth，详见决策记录）

## 已与用户达成的共识（决策记录 D1–D5）

| 编号 | 决策 | 结论 |
| --- | --- | --- |
| D1 | 测试体系真北 | **产品可用性/可靠性/质量为首要目标，无畏重构为其中一部分**；「展示品」非目标 |
| D2 | 失效模式优先级 | ① 分析产物正确性（脊梁，最阴险、最难兜）② 核心创作链路可用性 ③ 数据完整性/持久化 ④ 部署可起栈 ⑤ Cody/生成质量 |
| D3 | 正确性的现实前提 | **无 ground truth 且不可能有人工标准样本**；「产物正确性」降维为：自洽 + 跨引擎对账 + 重构行为保持，不声称「证明图谱正确」 |
| D4 | Golden 快照 | 砍掉「逐节点存整图 + 人工 bless 真值」的重活；指标化基线（L1/L2）**本期挂起、后续再做** |
| D5 | 图谱语义正确性 oracle | 方向：源码即唯一事实依据，用 agent + grep/sed 从源码独立推导事实、与 cypher 图谱对账；运行时 trace 为后续强 oracle。**整块挂起，后续单开**。主持人已确立 grep 为「单向漏召回探测」（只抓图谱漏掉源码里无歧义的东西，不做双向对账）的认知校准 |

## 待三方 grill 收敛的决策（D6 起）

- D6 集成/e2e 外部依赖供给策略（一次性隔离栈 vs 常驻测试栈；重引擎在哪层起）
- D7 测试金字塔配比与 unit/integration/e2e 边界定义
- D8 CI 闸门策略（覆盖率棘轮、性能回归门、PR 门 vs nightly、flaky 隔离）
- D9 `pkg/ir` 等零测试窟窿补测优先级
- D10 多语言 worker（Rust/Py/TS）测试策略
- D11 前端测试 + e2e（是否引入 Playwright）
- D12 agent/LLM 评测强化
- D13 数据完整性/迁移测试（Space/Revision/可见性/fork）
- D14 项目专用测试工具设计
- D15 测试组织/命名/是否引入 testify
- D16 落地切片顺序

## 约束

- 真实数据非模拟；隔离栈用完即焚、绝不复用主栈 `container_name` / `.data` 卷
- codex 后台 `< /dev/null`；阶段性 commit+push；落盘文档新加坡中文
- 每个 D6+ 决策须 codex/agy/claude subagent 三方共识方可定稿

## 验收

- D6–D16 全部三方共识并落盘 `03-design.md`
- 高优先级切片实施 + 真实验证（症状级），其余列 backlog 诚实标注
- `04-verification.md` / `05-delivery.md` 闭环
