# 三方论坛裁决（Claude 主持）

## 参与方与本轮表现

| 票 | 来源 | 状态 | 备注 |
|---|---|---|---|
| **#1 codex** | `codex exec -s read-only` | ✅ 完整产出 | 700 字内的结构化设计，含 tradeoff 表 |
| **#2 Explore-research** | Claude Explore subagent（独立研究方向） | ✅ 完整产出 | 业内做法 + go/packages issue ref + 学界图分析工具横评 |
| **#3 Claude** | 主持人本人 | ✅ 完整产出 | 独立分析，写完后才读其它两票 |
| (#4 agy) | `agy -p` | ⛔ 第一轮跑偏（读了 codex 票后只动手不思考，未产出方案；并把 prometheus job 重置回了 pending 让 worker 又跑了一轮） | 第二轮严格 prompt 重派，未及时回返 |

## 三票对比

### 问题 1：NeedDeps 内存膨胀

| | codex | Explore | Claude |
|---|---|---|---|
| 推荐 | **两阶段加载**：root 保留全量；deps 仅 export/types/import graph + 包级缓存 + 阶段后释放 AST | **删除 NeedDeps，改 NeedImports only** | **C3** = Load 后释放 deps Syntax/TypesInfo + 限并行 + SSA root-only |
| 内存预估 | 大降 | 17.8 → 2.5-3.5 GB | 17.8 → 4-6 GB |
| 精度损失 | callgraph 用 typed summary | RTA/VTA 损失 3-5% | RTA/VTA 损失 ~5%；默认 CHA 无损 |
| 工程量 | 中 | 小（1 行删 NeedDeps） | 小到中 |

**关键分歧**：Explore 票主张直接删 `NeedDeps`，但 Claude / codex 都意识到这会破坏 SSA 对 deps 类型信息的依赖。Explore 的证据（go/packages issue #31752/#33077）说的是"NeedImports 不带 NeedDeps 时 Imports 是 skeleton" —— 但 SSA 需要的不是 Imports 字段，而是 deps 的完整 `types.Package`，这必须有 NeedDeps。

> ⚠️ 实测验证项：Explore 的极简方案可能编译过但 SSA build 出 nil types，需要先做 5 分钟 spike 验证。

### 问题 2：CFG_TRUE self-loop SHACL 阻塞

| | codex | Explore | Claude |
|---|---|---|---|
| 推荐 | **改 analyzer 生成端跳过自环** | **改 analyzer 生成端跳过自环** | **改 SHACL（D2）**：把 CFG_* 从 no_self_loop_for_strong_edges 移除 |
| 性质 | "SHACL 是图契约不让步，generator 适配" | 同左 + 引用 CodeQL / Soufflé 允许自环 | "SHACL 规则原本写错了：CFG 自环是控制流原语，被一起列入是设计 bug" |
| 信息损失 | 5-15% 函数循环结构丢失 | 同左（但 Explore 评估损失"信息不丢可从 SSA Jump 重建"） | 0%（修对 contract） |

**关键分歧**：generator 端跳过自环 vs ADR 修订。

支持改 SHACL 的证据：
- ADR-0004 line 342 **本就明示** "CALLS / REFERENCES 等可以自环（递归函数 / 自引用类型）" —— 作者意识到自环对某些边语义合法，但把 CFG_* 误列入禁止名单
- CodeQL（业界事实标准）允许 BasicBlock 自环（Explore 票引用）
- 修 ADR 不引入 vocabulary 扩张，只是修正一条规则的覆盖范围

支持 generator 跳过的证据：
- codex 与 Explore 都直觉性倾向"不动 contract"
- 改 SHACL 必须走 ADR-0002 修订流程，工程负担略高

---

## 我的裁决

### 问题 1 → 取 **Claude 的 C3 方案**

**理由**：
1. codex 的"两阶段加载"在 go/packages 这个 API 上**不能原生分阶段**（mode flags 是全局的），落地必然是"加载后释放" + "SSA 仅 root"——这正是 C3 的具体形态
2. Explore 票的"NeedImports only" **大概率破坏 SSA**——这是一个未经验证的猜测；要先做 spike 才能采纳
3. C3 改动局部、可验证、可回滚，**先做 C3 拿实测数据**，如果还撑不住再上 codex 的 B/Claude 的 C4 流式 pipeline

**实施步骤**：
1. 改 `pkg/analyzer/golang/loader.go`：Load 后增加 `freeNonRootSyntax(pkgs []*packages.Package, rootPattern string)` 帮手，把非 root pkg 的 `Syntax`/`TypesInfo` 置 nil + `runtime.GC()`
2. 改 `pkg/analyzer/golang/ssa_builder.go`（或 `BuildSSA`）：只对 root pkgs 跑 `ssa.BuildPackage`，deps 走 imports
3. worker 容器加 env：`GOMAXPROCS=2` + `GOMEMLIMIT=12GiB`
4. 端到端验证 prometheus：VmRSS 应稳定在 ~6 GB 以内

### 问题 2 → 取 **Claude 的 D2 方案**（与 codex/Explore 不同）

**理由**：
1. ADR-0004 line 342 自己已经承认"自环对某些边是合法的"——CFG 控制流自环在所有命令式语言（Go/Java/Rust/C/Python）的 SSA 表示里都合法存在，是和 CALLS 自环同等性质的语义事实
2. codex 的"contract 不让步" 论调忽略了一个前提：**当前 contract 错了**。修正错的 contract 不是让步，是 ADR 工程纪律本身（ADR-0002 §2.2 流程就是为这类情况准备的）
3. generator 跳过自环会让"找循环结构"类查询失真——loop body / back-edge 是 program analysis 的一等公民
4. 工程成本极小：yaml 移除 1 个 token + Go validator 1 行常量改 + 一份 ADR 修订条目

**实施步骤**：
1. 修 `docs/adr/0004-vocabulary-domain-range.yaml` line 338：把 `CFG_*` 从 `no_self_loop_for_strong_edges` 的 description 移除；line 342 的 notes 补一行 "CFG_* 等控制流边可以自环（loop back-edges / 单 BB 死循环），这是程序分析的标准语义"
2. 同步改 `pkg/graph/neo4j/embed/0004-vocabulary-domain-range.yaml`（embed 镜像）
3. 修 `pkg/graph/neo4j/vocab_constraint.go` line 230-251 `isStrongEdgeType`：保留 CFG_* 作 strong（其它语义还在用），但 `ValidateBatchOutDegree` 的自环检查改成"strong AND NOT CFG_*"
4. 加单测：`for{}` Go 代码生成的 IR 应通过 SHACL 校验
5. 走 ADR-0002 §2.2 流程：在 ADR-0004 的 changelog 下记录 v1.1.x bug-fix 性质的修订

### 共识保留项

- 不许放弃 callgraph 精度 ✅
- 不许换更小样例 ✅
- 不许跳过 SHACL（**校验仍跑，规则修正而非禁用**）✅
- 验证必须基于实测，不许靠"代码能跑"代替 ✅

## 验证方案（统一）

```bash
# 1. Build worker
docker compose -f deployments/docker-compose.yml build worker

# 2. Recreate workers
docker compose up -d --force-recreate worker worker-java-runtime worker-rust-runtime generation-worker

# 3. 重置 prometheus job
docker exec codescalpel-postgres psql -U postgres -d codescalpel -c \
  "UPDATE jobs SET status='pending', attempts=0, locked_at=NULL, started_at=NULL, completed_at=NULL, error_message=NULL, progress=0 WHERE id='1c8decab-7637-494b-b9c7-054b6995d371';"

# 4. 每 30s 抓 VmRSS + status
while sleep 30; do
  docker exec codescalpel-worker grep VmRSS /proc/1/status
  docker exec codescalpel-postgres psql -U postgres -d codescalpel -t -c \
    "SELECT status, attempts, progress, LEFT(error_message,80) FROM jobs WHERE id='1c8decab-7637-494b-b9c7-054b6995d371';"
done

# 5. 终态校验（Neo4j）
docker exec codescalpel-neo4j cypher-shell -u neo4j -p $NEO4J_PASS \
  "MATCH ()-[r:CFG_TRUE|CFG_FALSE|CFG_NEXT]->() WHERE startNode(r).id=endNode(r).id RETURN count(r) AS cfg_self_loops_written;"
```

### 验收基线

- VmRSS peak ≤ **8 GB**（C3 之后；不动则保持 17 GB）
- prometheus job 终态 = `success`
- cfg_self_loops_written > 0（证明自环 CFG 边能被正常持久化）
- 节点 / 边总数 > 0（prometheus 至少几万节点）

## 一行结论

**Go analyzer 在 prometheus 级项目上的标准方案**：Load 后释放非 root 的 Syntax/TypesInfo + 限并行 + SSA 只跑 root pkgs；ADR-0004 修订把 CFG_* 从"自环禁止"名单移除（修正原始设计 bug，不是让步）。
