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
