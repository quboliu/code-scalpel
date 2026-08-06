# 03 方案设计 — 工业级测试体系

> 状态：**已定稿**（三方评审吸收 + confirm 轮 codex/opencode/claude 均回 CONSENSUS，2026-06-01）
> 主持人：Claude。每条记录三方立场与收敛结论。

## 设计原点（已定共识 D1–D5）

- 真北：产品可靠性 + 无畏重构（非展示品）
- 失效优先级：分析产物正确性 > 创作链路可用性 > 数据完整性 > 部署 > agent 质量
- 无 ground truth：正确性 = 自洽 + 跨引擎对账 + 重构行为保持
- 图谱语义 oracle（源码对账 / 运行时 trace）整块挂起，后续单开

## 全局设计原则（三方共识，新增）

1. **fail-closed**：测试被显式启用（`CS_TEST_STACK=1` / `INTEGRATION=1` 等）却缺依赖时，**必须 `t.Fatal` 失败，禁止 `t.Skip`**。skip 只允许在「未启用」时。否则等于把现状假绿制度化。
2. **主栈污染主动护栏**：测试连库前校验目标不是生产标识（库名 `codescalpel` / 主栈端口）且带 `CS_TEST_STACK=1` 显式标记，否则 `t.Fatal` 拒跑。不依赖「移除默认值」这种被动防御（挡不住手滑 `DB_HOST=localhost`）。
3. **身份校验**：隔离栈起容器时注入 run-id 标记，测试断言连接的就是本次 run-id 的栈。
4. **单一依赖描述源**：CI 与本地用同一份 compose（`deployments/` 下 test override），不维护 GHA `services:` 与 compose 两套（必漂移）。

## 现状最痛三点

1. CI 不起依赖 → integration/e2e 全 skip、零持续保护。
2. e2e/integration 默认连 localhost 主栈 → 跑飞污染主库。
3. 核心产物正确性仅 Go/gin 一条线有 MVP gate 断言，其余 6 语言裸奔。

---

## 决策 D6–D16（v1，含三方收敛）

### D6 外部依赖供给
**结论**：一次性隔离栈 + fail-closed + 主栈污染护栏 + 单一 compose 源。
- 新增 `scripts/test-stack.sh up|down`：基于 `deployments/docker-compose.cody-verify.yml`（已存在：端口偏移 5633/9200/8380、`.data-cody` 卷、`cody-verify` network）派生 test override，唯一 project name `cs-test-<runid>` + 临时卷，`down -v` 焚毁。仅起 PG+Neo4j+Redis+MinIO（不含重引擎/observability）。
- testutil 去掉 localhost 默认；未带 `CS_TEST_STACK=1` 且指向主栈标识 → `t.Fatal`。
- CI 用同一 compose（`docker compose up -d` + healthcheck 等待），非 GHA `services:`。
- 三方：codex/opencode/claude 均 AMEND→ 全部吸收（fail-closed、单一源、身份校验）。

### D7 金字塔与分层
**结论**：五层 + 新增「最小语义哨兵」进 PR 门。
1. unit（≥70%，进程内零依赖，PR）
2. integration（~20%，起 PG+Neo4j+Redis+MinIO 真写查，PR）
3. **语义哨兵（新增，PR）**：每语言 1 个 10–20 秒级最小 fixture，断言 contract facts。若某引擎冷启动实测 >PR 可容忍阈值则降 nightly。
4. analyzer-integration（重引擎全量 fixture，nightly）
5. e2e（极少，全栈，nightly）+ perf（四层，见 D8）
- 加 lint/目录约定防测试错层（opencode）。
- 三方：codex/claude 反对「重引擎全放 nightly 致六语言 PR 裸奔」→ 加哨兵层吸收；opencode 提错层防护→吸收。

### D8 CI 闸门
**结论**：
- **PR 门（必过）**：lint + `unit -race` + integration（隔离依赖）+ 语义哨兵 + 确定性 agent-eval + frontend + go-build。**任何被启用却 skip 的测试 = 失败**。
- **覆盖率**：全仓 total floor「只升不降」（现成 `go-test-coverage` action）；per-package 仅 warning（避免包重命名碎裂，opencode）。先把 10% warning 升为 total 不退化硬门。
- **nightly（非阻塞，但有 triage SLA）**：analyzer-integration 全语言 + e2e + perf 回归（benchstat vs baseline）+ pass@k / LLM-judge 趋势。**核心 analyzer nightly 失败升级为必处理事故 / 阻断 release**（codex），不是「开 issue 了事」。
- flaky `quarantine` tag 进独立非阻塞 job + 挂 issue + 到期复查。
- 三方：codex（skip=fail、nightly 太弱）、opencode（floor 粒度、triage SLA）全部吸收。

### D9 pkg/ir 等窟窿
**结论**：pkg/ir 最高优先。
- 第一层：结构不变量（id 唯一 / 无悬空引用 / 必填非空 / relation_type ⊆ 动态派生 canonical）。
- **第二层：fuzz**（随机程序喂 converter，断言不崩溃 + 不变量保持，opencode）。
- 其次 pkg/graph writer 纯逻辑补测。
- 三方：codex/claude AGREE；opencode 提 fuzz + fixture 成本被低估 → 吸收 fuzz，fixture loader 提前（见 D15）。

### D10 多语言 worker
**结论**：每语言 contract-facts fixture（非 counts 下界）。
- fixture 为**多文件 + 手算调用链**（非 10 行玩具，opencode），断言「必有节点/边/调用/导入/类型关系 + 绝不能有的」（codex），counts 仅烟测。
- **先设计「Go 测试如何触发 Rust/Py/TS worker」的基础设施**（opencode 指出这不是「一条测试」——需把 worker 以隔离栈方式起起来并投递 job）。
- 三方：codex（contract facts）、opencode（fixture 规模 + 触发基建）吸收。

### D11 前端
**结论**：降级为「前端 smoke」+ backlog 降优先。
- 后端契约由现有 Go e2e（full_flow / mvp_gate）覆盖；Playwright 只钉**纯前端断裂点**（创作→proposal→应用的 UI 态），标为 smoke 非 e2e（opencode），种子数据驱动避免混入重引擎/异步 flaky（codex）。
- 三方：claude（降 backlog）、codex（拆种子/完整）、opencode（叫 smoke）吸收。

### D12 agent/LLM 评测
**结论**：确定性 grader **保留 PR 硬门**（codex 纠正——它确定可重复，不该降级）；pass@k / 可选 LLM-judge 进 nightly 趋势、非阻塞。扩 eval case 需定**目标数 + 负责人**否则延期（opencode）。
- 三方：codex（不降级）、opencode（目标/owner）吸收。

### D13 数据完整性与迁移
**结论**（重写——原方案测死文件）：
- **先定 schema 真源**：生产是 GORM AutoMigrate（8 处）+ `internal/bootstrap/migrate_*.go`，`migrations/*.sql` 是**未接线孤儿**（claude 实证）。迁移测试 = 起空库 → 跑 **AutoMigrate + bootstrap migrate 链**（生产真实启动路径）→ 断言 schema / ltree / pgvector；**审计孤儿 sql 该删还是接线**。
- 加幂等、schema 漂移、回滚、数据迁移（非 schema 变更）场景（codex/opencode）。
- 数据完整性 integration：可见性 public↔private、fork/reference、Space ltree、Document Revision 不可变。
- 三方：claude（DISAGREE 测死文件，已纠正）、codex/opencode（幂等/漂移/回滚）吸收。

### D14 项目专用测试工具
**结论**：`graphtest` v0 = **可复用 contract assertion 库**（非 counts 报表 CLI，codex）。
- 提供：结构不变量 + 语义 contract facts 断言 + 差异报告；canonical 类型**继承 proto `EdgeType_name` 动态派生**（不硬编码，claude）。
- 复用边界：**MVP gate 测试改为调 graphtest**（graphtest 是底座，MVP gate / D10 哨兵都依赖它）。
- 源码对账审计器（D5）仅列骨架，本期不实现。
- 三方：codex（库非 CLI）、claude（动态派生）、opencode（复用边界）吸收。

### D15 测试组织与 testify
**结论**：testify 提前到**切片 1.5**（在大量补测前确立，避免双倍工时，opencode）。
- 新测一律 `testify/require`；存量碰到才迁；配 lint 边界 + 过渡期，禁无限期双风格。
- 同步做 fixture loader + testdata 约定 + 隔离环境 helper（codex 认为这比 testify 更重要）。
- 三方：opencode（提前）、claude（边界）、codex（loader 优先）吸收。

### D16 落地切片（重排，v1）
0. **【地基·最小】CI 起隔离依赖 + fail-closed + 主栈污染护栏 + 跑通 1 个 integration canary 真见红绿**（三方一致 FIRST）。
1. testutil 去 localhost + `test-stack.sh` 本地隔离栈 + 把现有 5 个 integration + mvp_gate 全部接入 CI。
1.5. **testify + fixture loader + testdata 约定**（前置，避免后续返工）。
2. pkg/ir 不变量 + fuzz（D9）**合并** graphtest contract 库雏形（D14）。
3. graphtest 通用化 + MVP gate 改调 graphtest（D14）。
4. 多语言 worker contract-facts 哨兵 + 跨语言 worker 触发基建（D10）。
5. 迁移测试（AutoMigrate+bootstrap 链）+ 数据完整性 + 孤儿 sql 审计（D13）。
6. 覆盖率 total floor 棘轮 + flaky quarantine（D8 剩余）。
7. **pipeline 失败模式 + 增量分析正确性 + 依赖 down 降级**（MISSING 吸收，见下）。
8. 前端 Playwright smoke（D11）。
9. agent-eval 扩展 + pass@k nightly 趋势（D12）。

### 新增维度（三方 MISSING 吸收，纳入切片 7 及 backlog）
- **pipeline 失败模式**（codex）：分析超时 / worker 崩溃 / 重复 job / 部分写图 / 重试幂等 / IR 导入回滚——比 happy path 更接近生产事故。
- **增量分析正确性**（opencode）：全量过但增量合并/更新静默错（产品高频场景，ADR 0005 核心）。
- **混沌/降级**（opencode）：PG/Neo4j/MinIO down 时降级行为（对应失效优先级 #4）。
- **主栈污染主动护栏**（claude）：已上升为全局设计原则 #2。

---

## 三方评审收敛记录

| 决策 | codex | opencode | claude-sub | 收敛 |
| --- | --- | --- | --- | --- |
| 全局原则 | fail-closed/run-id | 双轨漂移 | 污染护栏/死文件 | fail-closed+污染护栏+单一源 ✓ |
| D6 | AMEND | AMEND | AMEND | 全吸收 ✓ |
| D7 | AMEND(哨兵) | AGREE | AMEND | 加语义哨兵层 ✓ |
| D8 | AMEND(skip=fail) | AMEND(floor粒度) | AMEND | total floor+SLA ✓ |
| D9 | AGREE | AGREE(+fuzz) | AGREE | +fuzz ✓ |
| D10 | AMEND(facts) | AMEND(规模/基建) | AGREE | contract facts ✓ |
| D11 | AMEND | AGREE | AMEND(降级) | 前端 smoke+backlog ✓ |
| D12 | AMEND(不降级) | AGREE | AGREE | 确定性留 PR 门 ✓ |
| D13 | AMEND | AGREE | DISAGREE(死文件) | 测真实 schema 链 ✓ |
| D14 | AMEND(库) | AGREE | AGREE | contract 库 ✓ |
| D15 | AMEND | AMEND(提前) | AMEND | 切片1.5 ✓ |
| D16 | AMEND(收窄) | AMEND(重排) | AMEND(切片0) | 重排+切片0 ✓ |

> confirm 轮：仅就「主持人裁决点」（D8 floor 全仓粒度、D12 确定性留门、D7 哨兵进 PR、D16 切片 0 收窄）征询三方有无 blocking 反对，无则定稿。

## 实施状态（本 session）

| 切片 | 状态 | commit |
| --- | --- | --- |
| 0 CI 隔离依赖 + fail-closed canary | ✅ 验证 | b791412 |
| 1 testutil fail-closed | ✅ 验证 | 5737561 |
| 2 graphtest 契约库 + pkg/ir Go converter | ✅ 验证 | 5737561/c7550db |
| 6 覆盖率棘轮 | ✅ 验证 | c7550db |
| 5 迁移测试（真实 schema 链） | ✅ 验证 | d2a26ca |
| 2 延伸 pkg/ir Java converter | ✅ 验证 | 待 commit |
| 3 MVP gate 改调 graphtest | ⬜ backlog（需全栈） | — |
| 4 多语言 worker 哨兵 | ⬜ backlog（需重引擎） | — |
| 7 pipeline 失败模式/增量正确性/降级 | ⬜ backlog | — |
| 8 前端 Playwright smoke | ⬜ backlog（需全栈） | — |
| 9 agent-eval 扩展 | ⬜ backlog | — |
| 全栈 nightly | ⬜ backlog（需 CI image build） | — |
| testify + fixture loader（1.5） | ⬜ backlog | — |
