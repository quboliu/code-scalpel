# 05 交付总结与闭环

## 任务目标

修复 UA Cards native CodeGraph（`GET /graph/code`）只对 Go/TS 工作的根因，让 Rust/C++/C/Python
能 anchor 出 fileId、按目录分层；Java 如实判定。语言无关、对标地图 ground-truth、不丢功能、不糊弄。

## 变更说明（已完成）

三处语言无关根因修复（严格按 03-design）：

1. **修复 #1 — File 路径解析语言无关**（`pkg/graph/neo4j/code_display_projection.go`）
   `fileByPathIndex` 的键表 `("file","file_path","path")` → 追加 `"name"`。first-non-empty：
   Go/TS File 用 `file`（全路径，basename `name` 永不被取 → 零回归）；joern File 回退 `name`（全路径）。
   `:418 raw.fileByPath[s.file]` 随之对 joern 解析成功。

2. **修复 #2a — 采样不再按缺包崩塌**（同文件）
   新增 `codeSamplingGroupKey`：真实包 → 用包；无包但已 anchor → `path.Dir(file)` 按目录分桶；
   未 anchor（java）→ 留 "" 桶。消除 py/c "全塌进 "" 桶被截断成 128" 的假象。

3. **修复 #2 — file→目录分组语言无关**（`pkg/api/graph/code_graph_builder.go`）
   新增 `groupForNode`（真实包优先，否则按节点自身文件目录派生，镜像 `map_geojson.go` 的
   `path.Dir(FileID)`）；新增 `cardsUaGroupFromFileNode`（读 joern name 路径回退）；
   节点分组三处用法切到 `groupForNode`；File 节点 filePath 加 name 回退。
   `packageGroups` 仅保留供依赖边重键。

测试：projection 加 3 个新单测，builder 加 1 个新单测；Go 形状既有强测试作防回归。

### cypher 实测的各语言节点结构（决策依据）

- **Go/TS（健康）**：File `file` 属性=全路径，`name`=basename。symbol.file=全路径 → 匹配 `file`。
- **joern（rust/cpp/c/python）**：File `file`/`file_path`/`path` 空、`name`=全路径；**0 个 Package-CONTAINS-File**。
  symbol.file=全路径 → 匹配 File.name。
- **java**：**0 个 File 节点**；Package 直接 CONTAINS Class（非 File）；符号 `file`=`.class` 字节码路径且**不可靠**
  （SpringProperties、NativeDetector 都被错标成 AotDetector.class）；无 compilation-unit 节点。

### 选的 anchoring 方案及理由

选**路径匹配 `file`-then-`name`（first-non-empty per File）**，否决 File-DECLARES 边方案。
硬证据（各语言 anchored 覆盖率）：`File.file=symbol.file` 覆盖 Go/TS 全量、joern 为 0；
`File.name=symbol.file` 覆盖 joern 全量、Go/TS 为 0（故对 Go 加 name 是 0 匹配 → 零回归）；
`File-DECLARES` 对 **ts 为 0**（会回归 ts）、且漏部分 cpp(3733/3809)/go(6196/6284)。
两属性 first-non-empty 合并 = 全语言全覆盖 + 零回归，严格优于 DECLARES。

### Java 能否 anchor 的诚实结论

**不能在读模型层 anchor。** java **0 个 File 节点** → 结构视图无"建筑"可挂符号；且 `.class` `file`
属性本身错乱。修复 #1/#2 对 java 为 no-op（symbolFile 解析为空 → 仍无 fileId → 前端继续丢弃）。
**绝不**在读模型伪造 File 节点（既违纪律，数据也是错的）。
**Java 需 analyzer 层工作**：SootUp java worker（`code-scalpel-worker-java-soot`）应按 `.class`/`.java`
补发可靠的 File / compilation-unit 节点 + CONTAINS 边（File→符号 或 Package→File→符号），
native 结构视图才能支持 java。建议作为 v1.4 follow-up（与已知 java 残缺源码限制一并处理）。

## go test 真实结果

`go build ./...` 通过；`go vet` 通过；`gofmt -l` 空。
`go test ./pkg/graph/neo4j/... ./pkg/api/graph/...` 两包均 `ok`；
新增 4 个测试全 PASS，Go 形状既有强测试全 PASS（防回归）。详见 04。

## host 应跑的 live 跨语言对账清单（本 worktree 不能部署）

1. 重新构建并部署 server（`deployments/docker-compose.yml`，`server` 服务 `--build`）。
2. 登录取 token（admin@codescalpel.local / Admin123456!，仅走 shell），对每个项目打
   `GET /api/v1/projects/:id/graph/code`，统计 `symbols` / `symbolsWithFileId` / `layers`：

   | 项目 | id | 期望（改动后）|
   | --- | --- | --- |
   | rust-tokio | 55e05f18-c019-429e-b2fa-0beb0f0046f9 | fileId **0→3736**、层 **0→N(>0)** |
   | cpp-leveldb | 6455bdcd-6563-442b-91ed-bcbb4a29aea3 | fileId **0→3809**、层 **0→N(>0)** |
   | py-fastapi | 406d978f-9831-4fad-a055-4f120e5f3566 | symbols **128→数千**、fileId 全有、层 **0→N(>0)** |
   | java-spring | 6e807474-b65f-4e44-a744-f2319180fcd1 | **仍 0 fileId、0 层**（预期；需 analyzer 层，非本任务）|
   | go-dogfood | 971fb8c1-fad7-4a8a-b181-33132db7f064 | **不变** 6284/6284、93 层 |
   | go-prom | 2e258f4b-d873-41d1-8cc9-9438f03d84a2 | **不变** 8178/8178、104 层 |
   | ts-zod | ba927a56-422f-4b14-ac05-af72bc28f7f1 | **不变** 2662/2662、36 层 |

3. 前端症状级（`/frontend-verify`）：打开 rust/cpp/py 的 Cards 结构视图，确认不再空白、按目录分层显示。
4. 监控：关注 py/c 响应体积与 p95 延迟上升（per-dir 128 上限约束，非无界）。

## 闭环结论

- 代码侧最小闭环达成：根因修复 + 强单测全绿 + Go/TS 防回归 + java 诚实判定，证据级达标（绿 go test）。
- **未闭环项（需 host）**：改动后的 live 跨语言对账（清单见上）；本 worktree 受"不部署"约束无法执行。
- **follow-up（非本任务）**：java analyzer 层补 File/compilation-unit 节点。
