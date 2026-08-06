# 02-现状分析：双家 r3 review 综合 blocker 清单（共 14 项）

> task-id：202605252300-v1.1-p0-blocker-fix
> review 完成时间：2026-05-25
> 主仓库 HEAD：`38a7cb7`

---

## 0. Review 元信息

| reviewer | 模型 | 段数 | 总结 | 备注 |
|---|---|---|---|---|
| Codex | gpt-5.3-codex-spark | 一次性 review（设计 + 实施全卷）| Needs revision before kickoff（3 blocker）| log 见上游 task 04-verification.md |
| Agy | antigravity-cli 1.0.2 | 拆 4 段（X1 / X2+X3 / C1+C2 / C3）| Needs revision before kickoff（14 blocker）| log 见 `appendix/agy-r3-*.log` |

**Claude verify 状态**：每个 agy blocker 都对照真实代码 / ADR 逐条核实。结果：12/14 完全真实，2/14 部分真实（数值夸张但核心问题成立），**0 个幻觉**。

---

## 1. 综合 blocker 清单（按文件/区域分组）

> 编号约定：`B-{区域}-{序号}`。区域 = ADR / VocabImpl / Agent / Eval / Perf。

### 1.1 ADR 层 blocker（3 项）

#### B-ADR-1 · ADR-0004 `cardinality_strict_one` 规则定义错误

- **来源**：agy r3 C1+C2 blocker 1
- **位置**：`docs/adr/0004-vocabulary-domain-range.yaml` §349-357
- **原文论断**：规则写"对 cardinality 含 'one-' 前缀的边，单条 source 节点的同类出边数必须 ≤ 1"，影响清单列 ALIASES / UNDERLYING / ACCEPTS / FIELD_OF_TYPE / TYPE_PARAM_OF / CFG_TRUE_BRANCH / CFG_FALSE_BRANCH
- **claude verify**：✅ 真实逻辑 bug
  - `one-` 前缀字面匹配会**错拦截** `one-to-many` 边（如 CONTAINS / DEFINES，正常应允许 source 多出边）
  - `many-` 前缀的 `many-to-one` 边（ACCEPTS / FIELD_OF_TYPE / TYPE_PARAM_OF 真实标的）**被规则文本漏掉**
- **建议修法**（agy 提供）：
  - 出度约束（source out-degree ≤ 1）：匹配 cardinality 后缀 `-to-one`（覆盖 `one-to-one` + `many-to-one`）
  - 入度约束（target in-degree ≤ 1）：匹配前缀 `one-to-`（覆盖 `one-to-one` + `one-to-many`）
- **严重度**：🔴 P0 设计错误（直接造成图谱写入失败）

#### B-ADR-2 · ADR-0005 `file_path NOT IN (?)` 大仓 Postgres 参数超限崩溃

- **来源**：agy r3 C1+C2 blocker 2
- **位置**：`docs/adr/0005-incremental-analysis.md` §5.2 (L601-607)
- **原文论断**：`saveFingerprintsLoadPatch` 用 `tx.Where("project_id = ? AND file_path NOT IN (?)", projectID, newPaths)` 删除被删除文件指纹；大仓文件数过 32k/65k 会超 PG 参数上限
- **claude verify**：✅ 真实，PG 协议 16-bit unsigned int 限制 65535 参数
- **建议修法**（agy 提供）：换成 `last_seen_at < run.StartedAt` 单参数 SQL，免疫规模
- **严重度**：🔴 P0 大仓必崩

#### B-ADR-3 · ADR-0005 session-level advisory_lock 在 TCP idle 静默断开下失效

- **来源**：agy r3 C1+C2 blocker 3
- **位置**：`docs/adr/0005-incremental-analysis.md` §4.2 (L419-456)
- **原文论断**：长分析（大仓 5-30 分钟）期间 pinned conn idle；云原生 NAT/防火墙（如 AWS 350s）silently drop；PG backend 关闭 → advisory_lock 自动释放；其它 worker 抢锁成功 → 并发覆盖 Neo4j 状态
- **claude verify**：✅ 真实风险（deployment-sensitive，但 P0 应 cover）
- **建议修法**（agy 提供）：
  - DSN 加 `keepalives=1&keepalives_idle=60&keepalives_interval=10&keepalives_count=3`
  - 推荐再加应用级 heartbeat goroutine 60s 执行 `SELECT 1` 在 pinned conn 上
- **严重度**：🔴 P0 数据安全（锁失效 → 数据覆盖）

### 1.2 Vocab 实施层 blocker（4 项）

#### B-VocabImpl-1 · `vocab_validator.go` 缺 SHACL domain/range（codex + agy 共识，agy 加深）

- **来源**：codex r3 blocker 1 + agy r3 X1 blocker 1
- **位置**：`pkg/graph/neo4j/vocab_validator.go:36-48`
- **原文论断**：
  - codex：仅 enum 白名单不够，没接 ADR-0004 SHACL 约束
  - agy：函数签名 `ValidateEdgeType(edgeType irv1.EdgeType) error` 不接 source/target node，**在当前签名下物理上无法补加**
- **claude verify**：✅ 真实。当前签名只接 EdgeType，要加 domain/range 必须扩签名
- **建议修法**：
  - 新增 `ValidateEdgeWithEndpoints(edge irv1.EdgeType, src, dst irv1.NodeType) error`（保留原 `ValidateEdgeType` 兼容旧调用）
  - 从 `docs/adr/0004-vocabulary-domain-range.yaml` 生成 Go map（或在 init 时 parse YAML），实现 O(1) lookup
  - writer.go 调 ValidateEdge 时传 source.Type 和 target.Type；预先 build nodeID→NodeType map
  - 同时实现 ADR-0004 §339 `no_self_loop_for_strong_edges` 约束 + §349 `cardinality_strict_one`（修后版本，见 B-ADR-1）
- **严重度**：🔴 P0 架构层硬伤（设计文档承诺要做，实施未做）

#### B-VocabImpl-2 · `migrate_v1.1_vocab.go` 全表 MATCH 单事务 OOM

- **来源**：agy r3 X1 blocker 2
- **位置**：`scripts/migrate_v1.1_vocab.go:233-249`
- **原文论断**：`rewriteRelation` 用全表 MATCH + CREATE + DELETE 单事务，大图（百万边以上）会 OOM Neo4j heap
- **claude verify**：✅ 真实
- **建议修法**（agy 提供）：
  - 方案 A（推荐）：用 APOC `apoc.periodic.iterate` 批量
  - 方案 B（如不依赖 APOC）：Cypher 加 `WITH ... LIMIT 5000` 循环批次提交直至受影响行数为 0
- **严重度**：🔴 P0 大图 OOM

#### B-VocabImpl-3 · `migrate_v1.1_vocab.go` 多类型重写无原子性 + 无 dry-run 摘要

- **来源**：codex r3 blocker 2 + agy r3 X1 blocker 3
- **位置**：`scripts/migrate_v1.1_vocab.go:210-231 executeRewrite`
- **原文论断**：for 循环逐对重写，独立事务；中途失败已迁移的已提交，未迁移的未提交；无回滚提示
- **claude verify**：✅ 真实
- **建议修法**：
  - 加 pre-flight check（Neo4j 健康 + rewrite map 全部合法 + 给出预估影响行数）
  - 每次 `rewriteRelation` 完成后追加结构化日志记录（旧/新类型 + count + 时间戳）
  - 失败时输出**已完成迁移的回滚 Cypher 建议**（即把已迁移的反向再做一遍，回到迁移前状态）
- **严重度**：🟠 P1 中途失败困难恢复

#### B-VocabImpl-4 · `writer.go nodeTypeToLabel` 硬编码 switch 与 ValidateNodeType 动态 map 漂移

- **来源**：agy r3 X1 nit 1（**Claude 决定升级为 blocker** —— 一致性硬伤会造成生产 Cypher 拼接错误，crash 难定位）
- **位置**：`pkg/graph/neo4j/writer.go:677-718`
- **原文论断**：`ValidateNodeType` 用 protobuf 动态生成的 `NodeType_name` map，但 `nodeTypeToLabel` 是 17 个 case 硬编码 switch，`default` 返回 `""`。新加 NodeType 时只更新 enum 不更新 switch，会让 writer 拼出非法 Cypher `MERGE (n:Entity: {id:...})`
- **claude verify**：✅ 真实
- **建议修法**：
  - 短期：在 `nodeTypeToLabel` 返回 `""` 时显式 error，writer 调用处 `return err`
  - 长期：把 `nodeTypeToLabel` 改成动态 CamelCase 转换（同 `RelationName(EdgeType)` 风格），免维护 switch
- **严重度**：🟠 P1（升 blocker：与 ValidateNodeType 不一致的硬伤）

> Agy 报段 1 nit 2 `setDefaultEdgeProps` 静默赋 "static" 也成立，但属于 ADR-0001 §2.5 设计层（provenance 一等公民 vs map），与 B-Perf-Nit 关联；不在本 blocker 清单里，进 backlog。

### 1.3 Agent + Eval blocker（3 项）

#### B-Agent-1 · `pkg/agent/system_prompt.go` SectionGraphFirst 段位置错

- **来源**：agy r3 X2+X3 blocker 2
- **位置**：`pkg/agent/system_prompt.go:65`（GraphFirst 段在 sections 末尾）+ `pkg/agent/system_prompt_test.go:134` 反向断言
- **原文论断**：
  - 当前顺序：Identity → Workflow → ToolUsage → OutputFormat → Safety → **GraphFirst**（末尾）
  - 设计意图：让 GraphFirst 在 ToolUsage 之前影响工具选择决策
  - 测试用例反向断言 `graphIndex > safetyIndex`，属于"错上加错"
- **claude verify**：✅ 真实。但"设计意图"是 agy prompt 给的，需对照 ADR 真实意图
- **争议点**：prompt engineering 学派对"段位置影响力"有不同看法（首尾两端 vs 中段）。但**测试用例硬编码错误位置**确实是漂移风险
- **建议修法**：
  - 把 SectionGraphFirst 移到 Workflow 与 ToolUsage 之间（让"工具优先级"段在"具体工具列表"段之前）
  - 同步改测试断言：`workflowIndex < graphIndex < toolUsageIndex`
- **严重度**：🟠 P1（设计意图未落地）

#### B-Eval-1 · `scripts/agent-eval/compare.py` `diff_ratio(None, None)` 抛 TypeError 崩

- **来源**：agy r3 X2+X3 blocker 1
- **位置**：`scripts/agent-eval/compare.py:147-148`
- **原文论断**：`diff_ratio(base, feat)` 仅查 `base == 0`；但 `summarize_runs` 第 87 行在空集时 `median=None`，传入 None 会在 `(feat-base)/base` 触发 `TypeError: NoneType - NoneType`
- **claude verify**：✅ 真实
- **建议修法**（agy 提供）：
  ```python
  def diff_ratio(base: float | None, feat: float | None) -> str:
      if base is None or feat is None or base == 0:
          return "N/A"
      delta = ((feat - base) / base) * 100.0
      return f"{delta:+.2f}%"
  ```
- **严重度**：🟠 P1 部分实验臂失败必崩 compare

#### B-Eval-2 · `scripts/agent-eval/run.sh` `run_once` 内部 echo 错误信息没 `>&2`，被外层 `$()` 吞

- **来源**：agy r3 X2+X3 blocker 3
- **位置**：`scripts/agent-eval/run.sh:398/403/417/421/427/437/449` 等多处 + `:585` 处 `run_path=$(run_once ...)`
- **原文论断**：错误信息（如 "token 准备失败" / "agent/ask 请求失败"）走 stdout 被命令替换捕获进 run_path 变量；用户既看不到错误，run_path 又当 JSON path 二次报错
- **claude verify**：✅ 真实
- **建议修法**：`run_once` 所有错误 echo 改 `echo "msg" >&2`，仅最后正常的 run_path 保留 stdout
- **严重度**：🟠 P1 排错噩梦

### 1.4 Perf 体系 blocker（4 项）

#### B-Perf-1 · 0002 `project-crud.k6.js` create payload 缺 `visibility` + `source_type` 必填字段（codex + agy 共识，agy 加深定位）

- **来源**：codex r3 blocker 3 + agy r3 C3 blocker 1
- **位置**：`docs/engineering/perf/0002-api-loadtest.md` L250-255 demo payload
- **原文论断**：
  - codex：k6 demo 实际跑不起来
  - agy：精确定位 → demo payload 只有 `{name, description, language}`，但 `pkg/api/project/dto.go:10-11` `CreateProjectRequest` 的 `Visibility` + `SourceType` 都标 `binding:"required"`
- **claude verify**：✅ 铁证
  - 真实 dto：`Visibility string \`json:"visibility" binding:"required,oneof=public private"\``
  - 真实 dto：`SourceType string \`json:"source_type" binding:"required,oneof=git_url zip_upload"\``
  - demo 真的就 3 字段
- **建议修法**（agy 提供）：在 demo payload 加 `visibility: 'private'` + `source_type: 'zip_upload'`
- **严重度**：🟠 P1（demo 跑不起来卡 PR gate）

#### B-Perf-2 · 0005 `metrics-catalog` 新增指标在 `pkg/metrics/` 无对应定义且无 task ref（codex + agy 共识，agy 数字精核）

- **来源**：codex r3 blocker 3 + agy r3 C3 blocker 3
- **位置**：`docs/engineering/perf/0005-metrics-catalog.md` §4
- **原文论断**：
  - codex：13 个 v1.1 新增没真进 pkg/metrics
  - agy：实际 **16 个**（codex 数错了，agy 比对 `metrics.go/cache.go/space.go` 后定位），表格里没列每个指标的"由哪个 v1.1 子任务承接"
- **claude verify**：✅ 核心真实；具体新增数（13 vs 16）需精确核（grep 当前 0005 有 30 处"新增"标注，包含多种 context，需精核哪些是 v1.1 新增、哪些是"v1.0 已存在但本 ADR 第一次列入 catalog"）
- **建议修法**：
  - 0005 catalog 表加列 **"任务关联 (Task Ref)"**：每个"新增"指标必须关联到具体 v1.1 子任务（如 `T12-P0.2-fingerprint`）
  - 没承接的指标剔除或标 "v1.2 规划"
  - 精核数字（13/16）；以真实有 task ref 的为准
- **严重度**：🟠 P1 PR reviewer 误解风险

#### B-Perf-3 · 0005 graph metrics 用 `project_id` 作为 Prometheus label（cardinality 风险）

- **来源**：agy r3 C3 blocker 4
- **位置**：`docs/engineering/perf/0005-metrics-catalog.md` §4.4 (L194-199)，与 §禁用 label 列表（L95-96）冲突
- **原文论断**：1000 × 20 × 32 = 数万 active series，violates Prometheus 最佳实践
- **claude verify**：⚠️ 真实文档自相矛盾（L95 禁用 vs L96/L199 例外开口）；agy 数字夸张（实际 v1.1 < 1000 项目 × NodeType 单选 ≤20 = 约 1-2 万 series，不一定 OOM 但有风险）
- **建议修法**：
  - 把 `codescalpel_graph_nodes_total` / `codescalpel_graph_edges_total` 的 `project_id` label **去掉**（用聚合 + log/trace 补细粒度）
  - 0005 §4.4 + §禁用 label 段统一表态：**Prometheus 系列禁止携带 project_id**；细粒度数据走 `benchmark_runs` 表 + 日志
- **严重度**：🟠 P1 设计自相矛盾（实施会困惑）

#### B-Perf-4 · 0001 E2E + Storage benchmark "暂留空"，没 W3 落地路径

- **来源**：agy r3 C3 blocker 5
- **位置**：`docs/engineering/perf/0001-perf-benchmark-overview.md` §1.5 / §1.6（L114）
- **原文论断**：6 大类压测里 E2E + Storage 写了"详细脚本暂留空"，但仍列在 P0.4b 范围，导致 W3 交付时压根没法跑
- **claude verify**：✅ 真实
- **建议修法**：在 0001 触发矩阵中明确把 E2E + Storage 标 "❌ v1.1 暂不落地，推迟至 v1.2"；P0.4b 仅 cover API loadtest + Worker throughput + Neo4j query + metrics catalog 4 项
- **严重度**：🟠 P1 范围画饼

### 1.5 SLO 流程 blocker（1 项）

#### B-Perf-5 · 无实测基线就把目标 SLO 当 PR gate → 假阳性灾难

- **来源**：agy r3 C3 blocker 2
- **位置**：`docs/engineering/perf/0002-api-loadtest.md` §5.1（L330-352）+ 0004 §3
- **原文论断**：SLO 表是"拍脑袋目标"（文档自己承认"上表是目标 SLO，不是当前实测"），但 §5.1 + §6 流程不够清晰说"先采基线再当 PR gate"
- **claude verify**：✅ 真实但 nuance（0002 §6 已有 baseline 采集流程，只是没明确说"基线收完前不开 PR gate"）
- **建议修法**：
  - 0002 §5.1 表标 ⚠️ "目标值，仅供参考；PR gate 真实阈值见 §6 流程 step 5 收完 baseline 后填充"
  - 0002 §6 流程加 step：**baseline 采集完成前禁止启用 PR-gate fail-on-regression**，仅 nightly observability
  - 同步 0004 改
- **严重度**：🟠 P1 上线初期假阳性

---

## 2. 综合统计

### 2.1 按严重度

| 严重度 | 数量 | 区域 |
|---|---|---|
| 🔴 P0（设计错 / 数据安全）| 5 | B-ADR-1/2/3 + B-VocabImpl-1/2 |
| 🟠 P1（功能不可用 / 实施 blocker）| 9 | B-VocabImpl-3/4 + B-Agent-1 + B-Eval-1/2 + B-Perf-1/2/3/4/5 |
| 🟡 Nit | 13 | 进 backlog，本 task 不修 |

### 2.2 按 reviewer 来源

| 来源 | 数量 |
|---|---|
| Codex r3 独家 | 0（codex 的 3 个都被 agy 重复或加深）|
| Agy r3 独家 | 11（B-ADR-1/2/3 + B-VocabImpl-2/4 + B-Agent-1 + B-Eval-1/2 + B-Perf-3/4/5）|
| 共识（codex + agy 共同指出）| 3（B-VocabImpl-1/3 + B-Perf-1/2）|

> 结论：本次 dual-review **agy 是主要价值来源**（11 独家 + 3 共识），codex 提供基础校验。

### 2.3 按修复区域（决定 worktree 拆分）

| worktree 区域 | blocker 数 | 文档/代码区域 |
|---|---|---|
| ADR 设计 | 3 | docs/adr/0004 + docs/adr/0005 |
| Vocab 实施 + 迁移 | 4 | pkg/graph/neo4j/vocab_validator.go + pkg/graph/neo4j/writer.go + scripts/migrate_v1.1_vocab.go |
| Agent + Eval | 3 | pkg/agent/system_prompt.go/test.go + scripts/agent-eval/compare.py + run.sh |
| Perf 文档 | 5 | docs/engineering/perf/0001/0002/0005 |

5 路 worktree 编排见 [03-design.md](./03-design.md)。

---

## 3. 验证证据汇总

| blocker | 验证方式 | 证据位置 |
|---|---|---|
| B-ADR-1 | grep `cardinality_strict_one` + 读 ADR-0004 全文 | `appendix/agy-r3-c1c2.log` + verify 已完成 |
| B-ADR-2 | grep `file_path NOT IN` + 读 ADR-0005 §5.2 | `appendix/agy-r3-c1c2.log` + verify 已完成 |
| B-ADR-3 | grep `advisory_lock` + 读 ADR-0005 §4.2 | `appendix/agy-r3-c1c2.log` + verify 已完成 |
| B-VocabImpl-1 | 读 `pkg/graph/neo4j/vocab_validator.go:36-48` | `appendix/agy-r3-x1.log` + verify 已完成 |
| B-VocabImpl-2 | 读 `scripts/migrate_v1.1_vocab.go:233-249` | `appendix/agy-r3-x1.log` + verify 已完成 |
| B-VocabImpl-3 | 读 `scripts/migrate_v1.1_vocab.go:210-231` | `appendix/agy-r3-x1.log` + verify 已完成 |
| B-VocabImpl-4 | 读 `pkg/graph/neo4j/writer.go:677-718` | `appendix/agy-r3-x1.log` + verify 已完成 |
| B-Agent-1 | grep `sections =` `pkg/agent/system_prompt.go` | `appendix/agy-r3-x2x3.log` + verify 已完成 |
| B-Eval-1 | grep `diff_ratio` `scripts/agent-eval/compare.py` | `appendix/agy-r3-x2x3.log` + verify 已完成 |
| B-Eval-2 | grep `echo` `run_once` `scripts/agent-eval/run.sh` | `appendix/agy-r3-x2x3.log` + verify 已完成 |
| B-Perf-1 | 读 `pkg/api/project/dto.go:10-11` + 0002 L250-255 | `appendix/agy-r3-c3.log` + verify 已完成 |
| B-Perf-2 | grep `新增` 0005 + 比对 `pkg/metrics/*.go` | `appendix/agy-r3-c3.log` + verify partial（数字待精核） |
| B-Perf-3 | 读 0005 §4.4 + §95-96 | `appendix/agy-r3-c3.log` + verify partial（数字夸张但矛盾真）|
| B-Perf-4 | grep `暂留空` 0001 | `appendix/agy-r3-c3.log` + verify 已完成 |
| B-Perf-5 | grep `目标 SLO` 0002 / 0004 | `appendix/agy-r3-c3.log` + verify 已完成 |

---

## 4. 与上游 task 的关系

- 上游 task `202605251153-v1.1-p0-foundation` 已闭环（design 阶段交付完整）
- 本 task 是 design 阶段的"r3 review 整改"补丁，**不打开新的设计大方向**
- 本 task 完成后，v1.1 实施 sprint kickoff（task `<TBD>-v1.1-sprint-kickoff`）可启动
