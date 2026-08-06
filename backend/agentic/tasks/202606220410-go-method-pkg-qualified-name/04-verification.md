# 04 验证

## 一、单元 + 集成（已完成）

- `methodqn_test.go::TestMethodQualifiedName`：带包 `pkg.(Recv).Method` / 包空退回 `(Recv).Method`。
- `go build ./pkg/analyzer/golang/...` OK、`go vet` OK。
- **全 golang 包测试 `go test ./pkg/analyzer/golang/` 通过（12.2s）**——含 ir_converter / crosspkg_groundtruth 等真实 Go fixture，已跑新 qn 路径，零回归。
- 全仓 `go build ./...` OK。

## 二、症状级 live 验证（已完成）

部署：`docker compose build worker` → recreate worker（Go analyzer）+ generation-worker。
reseed：插入 pending go `code_analysis` job + `pg_notify('job_ready_go')`，re-analyze dogfood（job `e96d408b`，CPU-bound ~13min，**success/100**）。

### 方法 qn（核心，主控独立 cypher）

修后 active 方法 qn **全部带包**：
- `github.com/.../proto/ir/v1.(AnalysisMetrics).Reset`
- `github.com/.../pkg/analyzer/golang.(SSAAnalyzer).Analyze`
- `github.com/.../pkg/analyzer/javajdt.(JdtAnalyzer).Analyze`

### entityPackageExpr 跨包派生（insights UI 同款逻辑）

`(`-前缀端点的调用对：**修前 13996/20579（68%）→ 修后 842/12535（6.7%）**。

残留 713 个 `(`-前缀实体**全部 `no-file`**（`has_file=0`）——即 `(TypeAndValue).IsBuiltin`/`(UnmarshalOptions).unmarshalMessageSet`/`(pointer).BoolPtr` 这类 **go/types、protobuf、SSA 等外部依赖的 call-target**（callgraph callee 无 node.Package、无源文件）。**项目自有方法 0 个残留括号**——in-project 全部已正确带包。

### profile 架构图（门面，主控独立核对）

dogfood profile 重生成（succeeded）：架构图 **24 节点、含括号节点 0、全真实包名**；热点函数表方法名配**正确的真实包列**（`(JdtAnalyzer).Analyze` + `pkg/analyzer/javajdt`）——包已正确归属，`(Receiver)` 仅为标准 Go 方法记法。

## 三、结论

- ✅ **in-project 伪包根治**：项目自有类型/方法（`(AnalysisMetrics)` 等）现解析为真实包，profile 架构图 + insights UI 两处的 in-project 伪包**同根消除、零覆盖损失**。
- ⚠️ **残留 = 外部依赖 call-target（713，6.7%）**：`no-file` 的 stdlib/dep 方法仍 `(Receiver)`。这是**独立的 source-scoping（1c）** 范畴——非伪包（是真实外部类型），且其包节点支撑 library-dependency 分析，naive 删会破坏功能。已记为后续非破坏性（internal/external 标记）任务，**不在本任务**。
