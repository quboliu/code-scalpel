Reading additional input from stdin...
OpenAI Codex v0.133.0
--------
workdir: /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel
model: gpt-5.5
provider: openai
approval: never
sandbox: danger-full-access
reasoning effort: high
reasoning summaries: none
session id: 019e681e-b075-7802-b9bb-f2fbbf179283
--------
user
# Forum Brief — Go analyzer 在云监控/基础设施类项目上的双重瓶颈

## 你的角色

你是 Code Scalpel 项目的 Go analyzer 性能与正确性顾问。一个真实部署的样例项目（prometheus v3.11.3）暴露了两个 root cause 级别的问题。请基于下面的实测证据，**独立**给出一份"标准修复方案"。

**不许**给出"换更小的样例项目"这类规避建议——客户明确要求正面处理。

## 仓库背景

- 代码位置：`/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/`
- 主要语言：Go（worker / server / queue / analyzer）+ Neo4j（图存储）+ PG（队列）
- 当前里程碑：v1.2 已 code-complete（Java JDT + Rust rust-analyzer 替换 treesitter 半引擎），现在 prometheus 暴露的是 Go SSA pipeline 的承载力问题
- ADR 规则：`docs/adr/0004-vocabulary-shacl.md` 定义了 SHACL 边/节点约束，CFG_TRUE_BRANCH 列为 strong-edge，禁止 self-loop

## 实测证据（症状级，非推演）

### 问题 1：内存指数膨胀

| 指标 | 数值 |
| --- | --- |
| prometheus 自身 .go 文件数 | 1826 个 / 28 MB（zip 6.4 MB） |
| go.sum 行数 ≈ transitive module 数 | 828 ≈ 414 个 module |
| worker `/go/pkg/mod` 落盘 | 1.1 GB |
| worker 主进程 VmPeak | **20.7 GB**（已超 19.5 GB 容器/主机总内存） |
| worker 主进程 VmRSS（峰值观测） | **17.8 GB** |
| swap 用量 | 3.6 GB |
| OOMKilled | false（系统勉强撑过，但严重 swap thrashing） |

prometheus 依赖整套云 SDK：AWS（ec2 / ecs / elasticache / kafka / rds / lightsail / sts）、Azure（azcore / azidentity / armcompute / armnetwork）、Docker、DigitalOcean、k8s service discovery、HashiCorp Consul/Vault 等。

### 问题 2：CFG_TRUE_BRANCH self-loop SHACL 阻塞

Worker 实际错误信息：

```
failed to write to Neo4j: phase 2 recreate edges:
writer: vocab validation failed:
invalid edge batch out-degree:
edge CFG_TRUE is strong and does not allow self-loop
```

prometheus 含 `for { ... continue }` 风格的死循环，在 SSA 层产生 basic block 的自环 CFG 边，违反 ADR-0004 SHACL strong-edge 约束。**整个 IR 写入失败、整次分析作废**。

gin / tokio / spring-core 因体量小且不含此类循环结构没有触发。

## 关键代码路径

### Go analyzer 入口与配置

`pkg/analyzer/golang/loader.go::LoadPackages` —— 当前 mode：

```go
mode := packages.NeedName |
    packages.NeedFiles |
    packages.NeedCompiledGoFiles |
    packages.NeedImports |
    packages.NeedDeps |          // ← 递归加载所有 transitive 依赖
    packages.NeedTypes |
    packages.NeedSyntax |
    packages.NeedTypesInfo
```

环境变量已设：`GOTOOLCHAIN=local`、`GOFLAGS=-mod=mod`、`GOWORK=off`。

### Go pipeline 阶段（`pkg/analyzer/golang/analyzer.go::analyzeWithOpts`）

按顺序：
1. `LoadPackages`（go/packages，含 NeedDeps）
2. `BuildSSA`（golang.org/x/tools/go/ssa）
3. `BuildCallGraph`（默认 CHA，支持 rta/static/vta）
4. `Collector.Collect`
5. `extractAllCFGs`（生成 basic block + CFG_NEXT/CFG_TRUE/CFG_FALSE 边）
6. `extractDataFlow`
7. `ToIR`、`enrichIRWithAST`、`appendCFGToIR`、`appendDataFlowToIR`
8. 各种 `appendImplementsToIR` / `appendConcurrencyToIR` / `appendSSAEdgesToIR`

每阶段都打了 `analysis_stage_duration_seconds` 直方图。

### CFG 边生成（`pkg/analyzer/golang/cfg.go` line 260-281）

```go
for _, edge := range cfg.Edges {
    fromID := fmt.Sprintf("bb:%s:%d", cfg.FunctionID, edge.FromBlock)
    toID   := fmt.Sprintf("bb:%s:%d", cfg.FunctionID, edge.ToBlock)
    var edgeType irv1.EdgeType
    switch edge.BranchType {
    case CFGBranchTrue:  edgeType = irv1.EdgeType_EDGE_TYPE_CFG_TRUE_BRANCH
    case CFGBranchFalse: edgeType = irv1.EdgeType_EDGE_TYPE_CFG_FALSE_BRANCH
    default:             edgeType = irv1.EdgeType_EDGE_TYPE_CFG_NEXT
    }
    ir.Edges = append(ir.Edges, &irv1.Edge{
        SourceId: fromID, TargetId: toID, Type: edgeType,
    })
}
```

无 self-loop 守卫；basic block ID 重名时也直接产边（`for{}` 在 SSA 里可能产生 BB→BB 自环）。

### SHACL 校验（`pkg/graph/neo4j/vocab_constraint.go::ValidateBatchOutDegree`）

```go
if constraint.StrongEdge && edge.GetSourceId() == edge.GetTargetId() {
    return fmt.Errorf("edge %s is strong and does not allow self-loop", RelationName(edge.GetType()))
}
```

strong edges 包括：CONTAINS / DEFINES / DECLARES / IMPLEMENTS / EXTENDS / EMBEDS / ALIASES / UNDERLYING / CONSTRAINS / TYPE_PARAM_OF / FIELD_OF_TYPE / PROMOTES / **CFG_NEXT / CFG_TRUE_BRANCH / CFG_FALSE_BRANCH**。

## 约束

- 不能放弃 callgraph 精度（这是 v1.x analyzer 的核心价值）
- 不能改用更小样例项目（用户明确禁止）
- 不能跳过 SHACL（vocabulary 完整性是 ADR-0001/0004 的基石）
- 必须给"可验证 / 可回滚"的方案
- 改动控制在 Go analyzer + SHACL vocab + worker 三个模块内

## 你需要交付什么（≤ 700 字）

1. **问题 1 候选方案**（≥ 2 个），每个含
   - 设计要点（一段话）
   - 内存/精度/工程量 tradeoff（表格）
2. **问题 2 候选方案**（≥ 2 个），每个含
   - 是改 analyzer（生成端去重/跳过）还是改 SHACL（允许 CFG self-loop）的归类
   - 对图查询语义的影响（一段话）
3. **你的推荐**（每个问题各一）+ 一句话理由
4. **验证方案**：3-5 行 bash + 关键 SQL/cypher，能让 Claude 端到端验证
5. **一行结论**：用 ≤ 30 字总结你的标准方案

不需要写实施代码，重点是设计判断。
codex
我会按仓库规则把这次纯分析任务落一个最小交付文档，同时把回复控制在你要求的 700 字以内。先确认当前时间并创建任务目录，然后给出设计判断。
exec
/bin/bash -lc 'date +%Y%m%d%H%M' in /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel
 succeeded in 0ms:
202605270228

codex
任务 ID 采用 `202605270228-go-analyzer-prometheus-bottlenecks`。我只落最小闭环文档，不改代码、不改配置。
exec
/bin/bash -lc 'mkdir -p agentic/tasks/202605270228-go-analyzer-prometheus-bottlenecks' in /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel
 succeeded in 0ms:
apply patch
patch: completed
/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/agentic/tasks/202605270228-go-analyzer-prometheus-bottlenecks/05-delivery.md
/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/agentic/tasks/202605270228-go-analyzer-prometheus-bottlenecks/commands.md
diff --git a/agentic/tasks/202605270228-go-analyzer-prometheus-bottlenecks/05-delivery.md b/agentic/tasks/202605270228-go-analyzer-prometheus-bottlenecks/05-delivery.md
new file mode 100644
index 0000000000000000000000000000000000000000..3da888991664c4bcf93ab7086d0be2ab90e3aca4
--- /dev/null
+++ b/agentic/tasks/202605270228-go-analyzer-prometheus-bottlenecks/05-delivery.md
@@ -0,0 +1 @@
+本任务目标是基于 prometheus v3.11.3 在 Go analyzer 上暴露的内存膨胀与 CFG_TRUE_BRANCH self-loop 阻塞，给出可验证、可回滚的标准修复方案。结论：问题一推荐把 Go pipeline 改为分层加载与按包 SSA 构建，保留目标包完整类型/语法与 callgraph 精度，但对依赖做 export/type 信息边界和缓存化，避免 NeedDeps+NeedSyntax 把 400+ transitive module 全量 AST/TypesInfo 驻留；问题二推荐在 analyzer CFG 生成端对强 CFG 边做 canonical 去重并跳过 self-loop，同时保留 basic block 节点，不放宽 SHACL vocabulary。关键决策是让 SHACL 继续作为图契约，生成端负责把 SSA 内部合法自环映射成图模型允许的结构。
diff --git a/agentic/tasks/202605270228-go-analyzer-prometheus-bottlenecks/commands.md b/agentic/tasks/202605270228-go-analyzer-prometheus-bottlenecks/commands.md
new file mode 100644
index 0000000000000000000000000000000000000000..04551e406789307394be6bec79876cbfb840d96d
--- /dev/null
+++ b/agentic/tasks/202605270228-go-analyzer-prometheus-bottlenecks/commands.md
@@ -0,0 +1,5 @@
+| 序号 | 命令/工具 | 用途说明 | 执行结果 |
+| --- | --- | --- | --- |
+| 1 | `date +%Y%m%d%H%M` | 生成任务 ID 时间前缀 | 成功，输出 `202605270228` |
+| 2 | `mkdir -p agentic/tasks/202605270228-go-analyzer-prometheus-bottlenecks` | 创建任务交付目录 | 成功 |
+| 3 | `apply_patch` | 写入最小闭环交付文档与命令记录 | 成功 |

diff --git a/agentic/tasks/202605270228-go-analyzer-prometheus-bottlenecks/05-delivery.md b/agentic/tasks/202605270228-go-analyzer-prometheus-bottlenecks/05-delivery.md
new file mode 100644
index 0000000000000000000000000000000000000000..3da888991664c4bcf93ab7086d0be2ab90e3aca4
--- /dev/null
+++ b/agentic/tasks/202605270228-go-analyzer-prometheus-bottlenecks/05-delivery.md
@@ -0,0 +1 @@
+本任务目标是基于 prometheus v3.11.3 在 Go analyzer 上暴露的内存膨胀与 CFG_TRUE_BRANCH self-loop 阻塞，给出可验证、可回滚的标准修复方案。结论：问题一推荐把 Go pipeline 改为分层加载与按包 SSA 构建，保留目标包完整类型/语法与 callgraph 精度，但对依赖做 export/type 信息边界和缓存化，避免 NeedDeps+NeedSyntax 把 400+ transitive module 全量 AST/TypesInfo 驻留；问题二推荐在 analyzer CFG 生成端对强 CFG 边做 canonical 去重并跳过 self-loop，同时保留 basic block 节点，不放宽 SHACL vocabulary。关键决策是让 SHACL 继续作为图契约，生成端负责把 SSA 内部合法自环映射成图模型允许的结构。
diff --git a/agentic/tasks/202605270228-go-analyzer-prometheus-bottlenecks/commands.md b/agentic/tasks/202605270228-go-analyzer-prometheus-bottlenecks/commands.md
new file mode 100644
index 0000000000000000000000000000000000000000..04551e406789307394be6bec79876cbfb840d96d
--- /dev/null
+++ b/agentic/tasks/202605270228-go-analyzer-prometheus-bottlenecks/commands.md
@@ -0,0 +1,5 @@
+| 序号 | 命令/工具 | 用途说明 | 执行结果 |
+| --- | --- | --- | --- |
+| 1 | `date +%Y%m%d%H%M` | 生成任务 ID 时间前缀 | 成功，输出 `202605270228` |
+| 2 | `mkdir -p agentic/tasks/202605270228-go-analyzer-prometheus-bottlenecks` | 创建任务交付目录 | 成功 |
+| 3 | `apply_patch` | 写入最小闭环交付文档与命令记录 | 成功 |

codex
**需求分析摘要**
目标是正面支撑 prometheus 级 Go 项目，不跳过 SHACL，不降 callgraph 精度。

**现状/设计摘要**
问题 1 候选：

| 方案 | 设计要点 | 内存 | 精度 | 工程量 |
| --- | --- | --- | --- | --- |
| A 推荐 | 两阶段加载：root packages 保留 `NeedSyntax/TypesInfo`；deps 只取 export/types/import graph；SSA/CFG 只建 root 与实际 reachable deps，包级缓存、阶段后释放 AST | 大降 | 保持目标代码 callgraph，deps 用 typed summaries | 中 |
| B | 保留全量 NeedDeps，但按 package batch 构建 SSA/CFG/IR，写入后释放，callgraph 用离线摘要合并 | 峰值可控 | 可保持，但摘要边界复杂 | 高 |
| C | worker memory budget：检测 VmRSS/pprof，超过阈值降并发、分片重试 | 防 OOM | 不改变 | 低；治标 |

问题 2 候选：

| 方案 | 归类 | 图查询语义 |
| --- | --- | --- |
| A 推荐 | analyzer 端 canonical 去重并跳过 `source==target` 的 strong CFG 边，保留 BB 节点 | 查询仍看到循环块；只是不把 SSA 自环表达成 SHACL 禁止的强边 |
| B | SHACL 改为允许 CFG self-loop | 保留 SSA 原貌，但削弱 ADR-0004 strong-edge 契约，所有 CFG 查询需处理自环 |
| C | analyzer 引入 `CFG_BACK_EDGE`/`CFG_LOOP` 弱边 | 语义最清楚，但要扩 vocabulary、writer、查询与 ADR，工程面较大 |

**推荐**
问题 1 选 A：把依赖从“全量源码常驻”改成“typed boundary + reachable summary”，解决 root cause。  
问题 2 选 A：SHACL 不让步，生成端适配图契约。

**验证结果/方案**
```bash
go test ./pkg/analyzer/golang ./pkg/graph/neo4j ./pkg/worker
docker compose up -d neo4j postgres worker
code-scalpel analyze --repo prometheus --ref v3.11.3 --lang go
ps -o pid,vsz,rss,cmd -C worker
```

```sql
select status,error from jobs order by created_at desc limit 1;
```

```cypher
MATCH ()-[r:CFG_TRUE_BRANCH|CFG_FALSE_BRANCH|CFG_NEXT]->()
WHERE startNode(r).id=endNode(r).id RETURN count(r);
```

**交付总结与闭环结论**
已落盘：[05-delivery.md](/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/agentic/tasks/202605270228-go-analyzer-prometheus-bottlenecks/05-delivery.md:1)。

一行结论：分层加载依赖，生成端清洗 CFG 自环。
diff --git a/agentic/tasks/202605270228-go-analyzer-prometheus-bottlenecks/05-delivery.md b/agentic/tasks/202605270228-go-analyzer-prometheus-bottlenecks/05-delivery.md
new file mode 100644
index 0000000000000000000000000000000000000000..3da888991664c4bcf93ab7086d0be2ab90e3aca4
--- /dev/null
+++ b/agentic/tasks/202605270228-go-analyzer-prometheus-bottlenecks/05-delivery.md
@@ -0,0 +1 @@
+本任务目标是基于 prometheus v3.11.3 在 Go analyzer 上暴露的内存膨胀与 CFG_TRUE_BRANCH self-loop 阻塞，给出可验证、可回滚的标准修复方案。结论：问题一推荐把 Go pipeline 改为分层加载与按包 SSA 构建，保留目标包完整类型/语法与 callgraph 精度，但对依赖做 export/type 信息边界和缓存化，避免 NeedDeps+NeedSyntax 把 400+ transitive module 全量 AST/TypesInfo 驻留；问题二推荐在 analyzer CFG 生成端对强 CFG 边做 canonical 去重并跳过 self-loop，同时保留 basic block 节点，不放宽 SHACL vocabulary。关键决策是让 SHACL 继续作为图契约，生成端负责把 SSA 内部合法自环映射成图模型允许的结构。
diff --git a/agentic/tasks/202605270228-go-analyzer-prometheus-bottlenecks/commands.md b/agentic/tasks/202605270228-go-analyzer-prometheus-bottlenecks/commands.md
new file mode 100644
index 0000000000000000000000000000000000000000..04551e406789307394be6bec79876cbfb840d96d
--- /dev/null
+++ b/agentic/tasks/202605270228-go-analyzer-prometheus-bottlenecks/commands.md
@@ -0,0 +1,5 @@
+| 序号 | 命令/工具 | 用途说明 | 执行结果 |
+| --- | --- | --- | --- |
+| 1 | `date +%Y%m%d%H%M` | 生成任务 ID 时间前缀 | 成功，输出 `202605270228` |
+| 2 | `mkdir -p agentic/tasks/202605270228-go-analyzer-prometheus-bottlenecks` | 创建任务交付目录 | 成功 |
+| 3 | `apply_patch` | 写入最小闭环交付文档与命令记录 | 成功 |

tokens used
11,871
**需求分析摘要**
目标是正面支撑 prometheus 级 Go 项目，不跳过 SHACL，不降 callgraph 精度。

**现状/设计摘要**
问题 1 候选：

| 方案 | 设计要点 | 内存 | 精度 | 工程量 |
| --- | --- | --- | --- | --- |
| A 推荐 | 两阶段加载：root packages 保留 `NeedSyntax/TypesInfo`；deps 只取 export/types/import graph；SSA/CFG 只建 root 与实际 reachable deps，包级缓存、阶段后释放 AST | 大降 | 保持目标代码 callgraph，deps 用 typed summaries | 中 |
| B | 保留全量 NeedDeps，但按 package batch 构建 SSA/CFG/IR，写入后释放，callgraph 用离线摘要合并 | 峰值可控 | 可保持，但摘要边界复杂 | 高 |
| C | worker memory budget：检测 VmRSS/pprof，超过阈值降并发、分片重试 | 防 OOM | 不改变 | 低；治标 |

问题 2 候选：

| 方案 | 归类 | 图查询语义 |
| --- | --- | --- |
| A 推荐 | analyzer 端 canonical 去重并跳过 `source==target` 的 strong CFG 边，保留 BB 节点 | 查询仍看到循环块；只是不把 SSA 自环表达成 SHACL 禁止的强边 |
| B | SHACL 改为允许 CFG self-loop | 保留 SSA 原貌，但削弱 ADR-0004 strong-edge 契约，所有 CFG 查询需处理自环 |
| C | analyzer 引入 `CFG_BACK_EDGE`/`CFG_LOOP` 弱边 | 语义最清楚，但要扩 vocabulary、writer、查询与 ADR，工程面较大 |

**推荐**
问题 1 选 A：把依赖从“全量源码常驻”改成“typed boundary + reachable summary”，解决 root cause。  
问题 2 选 A：SHACL 不让步，生成端适配图契约。

**验证结果/方案**
```bash
go test ./pkg/analyzer/golang ./pkg/graph/neo4j ./pkg/worker
docker compose up -d neo4j postgres worker
code-scalpel analyze --repo prometheus --ref v3.11.3 --lang go
ps -o pid,vsz,rss,cmd -C worker
```

```sql
select status,error from jobs order by created_at desc limit 1;
```

```cypher
MATCH ()-[r:CFG_TRUE_BRANCH|CFG_FALSE_BRANCH|CFG_NEXT]->()
WHERE startNode(r).id=endNode(r).id RETURN count(r);
```

**交付总结与闭环结论**
已落盘：[05-delivery.md](/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/agentic/tasks/202605270228-go-analyzer-prometheus-bottlenecks/05-delivery.md:1)。

一行结论：分层加载依赖，生成端清洗 CFG 自环。
