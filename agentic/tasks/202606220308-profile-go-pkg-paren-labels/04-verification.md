# 04 验证

## 一、单元（已完成）

`pkg/artifact/neo4j_test.go` `TestNormalizeGraphPackagePath_RejectsReceiverFragments`：
- `(AnalysisMetrics)` / `(messageState)` / `(*RustAnalyzer)` / `pkg.(Receiver)` → `""`（剔除）
- 真实包 `github.com/acme/proto/ir/v1` / `sync` 保留；`/pkg/` 等 marker 截断行为不变。

命令：
- `go build ./pkg/artifact/...` → OK
- `go test ./pkg/artifact/` → `ok 0.017s`（含 mermaid/orchestrator，未破）
- `go build ./...` → 全仓 OK

（排查记录：初版测试把 `github.com/acme/app/api` 期望写成原样，被既有 `/app/` marker 截断为 `app/api` —— 是测试预期错，非代码错，已改用无 marker 路径。）

## 二、症状级 live 验证（已完成）

部署：`docker compose build worker`（新镜像）→ recreate `worker` + `generation-worker`。
触发：登录 demo admin → `POST /projects/{dogfood}/artifacts/tracks/profile/rerun` → run `984805d5` **succeeded**。

### 架构图（门面，决定性）

- `architecture_diagram` meta：injected=true，**node_count 27 → 24**（3 个伪包节点消失），edge_count 60。
- 产物 mermaid（item `59039bfd` 最新 revision）：**24 个节点定义，含括号节点 = 0**。
- 全部节点标签为真实包短名：`javajdt / runtime / neo4j / main / assetcore / v1 / treesitter / analyzer / golang / metrics / scripts / config / graphtest / models / database / java / common / javasoot`。
- 修复前（切片1）：含 `(RustAnalyzerAnalyzer)` `(JdtAnalyzer)` `(AnalysisMetrics)` 等伪包节点。✓ 已消除。

### 画像正文

- 剩余 4 处 `(Receiver).Method`（`(JdtAnalyzer).Analyze` 扇出 2193 等）**全部在「热点函数（按扇出排序）」/ 维护风险 / 深挖清单**，是**真实方法**，且**正确标注其真实包**（`pkg/analyzer/javajdt`）—— 标准 Go 方法记法，非伪包，正确无需改。
- 旧"伪包当包节点"的问题（架构图/包关系）已根除。

## 三、结论 + 遗留

- ✅ 用户诉求（架构图门面的类型名伪包标签）已 live 坐实消除。
- ⚠️ **遗留（深层根因，另立项）**：`(RustAnalyzerAnalyzer)` 的受体名重复 + Go 方法无包限定 + Go 无 source-scoping（图含大量 protobuf/stdlib 外部方法）—— Go analyzer 级问题（Go 版 Wave B），需 analyzer 改 + reseed，本任务不涉及。
- ⚠️ 共享 `entityPackageExpr` 仍会在 **insights UI** 的跨包面板产生同类伪包（本任务只修了 profile 证据层，未动共享查询）；如需治理 UI 侧另评估。
