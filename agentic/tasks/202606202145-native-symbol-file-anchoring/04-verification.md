# 04 部署与验证

> 约束：本任务在隔离 worktree，**不能部署、不跑 docker compose**。证据靠 go test + 只读 curl baseline。
> 本次改动的 live 验证由 host 执行（清单见 05）。

## 构建 / 静态检查

| 命令 | 结果 |
| --- | --- |
| `go build ./...` | 通过（BUILD OK）|
| `go vet ./pkg/graph/neo4j/... ./pkg/api/graph/...` | 通过（VET OK）|
| `gofmt -l <四个改动文件>` | 空（全部已格式化；projection 文件首次 gofmt -w 修正注释列表缩进）|

## 单元测试（真实输出）

`go test ./pkg/graph/neo4j/... ./pkg/api/graph/... -run 'Code|FileByPath|SamplingGroup' -v`：

```
--- PASS: TestAssembleCodeProjectionFullWhenUnderBudget (0.00s)
--- PASS: TestAssembleCodeProjectionSamplesWhenOverBudget (0.00s)
--- PASS: TestFileByPathIndexFallsBackToNameForJoern (0.00s)          # 新增（修复#1）
--- PASS: TestCodeSamplingGroupKey (0.00s)                            # 新增（修复#2a）
--- PASS: TestAssembleCodeProjectionAnchorsJoernShapeByDirectory (0.00s) # 新增（#1+#2a 端到端）
--- PASS: TestAssembleCodeProjectionAggregatesInternalImports (0.00s)
ok  	github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j	0.017s
--- PASS: TestGetCardsUaCodeGraphReturnsNoContentWhenProducerIsNotReady (0.00s)
--- PASS: TestGetCardsUaCodeGraphKeepsProjectAuthorization (0.00s)
--- PASS: TestBuildCardsUaCodeGraphDerivesPackageFileSymbolRoles (0.00s)        # Go 保形（既有）
--- PASS: TestBuildCardsUaCodeGraphNormalizesPackageIdsAndDependencies (0.00s)  # Go 保形（既有）
--- PASS: TestBuildCardsUaCodeGraphAnchorsJoernShapeByDirectory (0.00s)         # 新增（修复#2）
ok  	github.com/quboliu/code-scalpel/backend/pkg/api/graph	0.015s
```

全包跑（无 -run）：两包均 `ok`。

## 测试覆盖的断言要点

- **修复 #1**：`fileByPathIndex` 对 joern 形状 File（路径在 `name`）解析成功；Go 形状用 `file`（全路径），
  basename `name` **不**进索引（无碰撞污染）。
- **修复 #2a**：`codeSamplingGroupKey` —— 真实包优先 / 无包但已 anchor 按 `path.Dir` / 未 anchor 留 ""；
  端到端：超预算时 joern 符号按目录分桶，两个目录各保代表（Returned=2），而非塌进单一 "" 桶只剩 1。
- **修复 #2**：builder 对 joern 形状（无 Package 节点、路径在 name）给符号盖 `fileId`、按目录出 `packageId` 与
  `layers`（修复前为 0），File 节点展示 name 路径。
- **Go 保形（防回归）**：既有两个 Go 形状 builder 测试（含 packageId 归一 + 依赖边 + 层数）全过——
  `groupForNode` 的"真实包优先"分支逐字段复现 Go 旧行为。

## 只读 live baseline（改动前，作对照）

`GET /api/v1/projects/:id/graph/code`（只读 :8080）：

| 项目 | symbols | 带 fileId | 层 | 说明 |
| --- | --- | --- | --- | --- |
| rust-tokio | 3736 | 0 | 0 | 坏 |
| cpp-leveldb | 3809 | 0 | 0 | 坏 |
| py-fastapi | 128 | 0 | 0 | 坏（16171 被截断成 128）|
| java-spring | 128 | 0 | 0 | 坏（无 File 节点，需 analyzer 层）|
| go-dogfood | 6284 | 6284 | 93 | 健康（不许回归）|
| go-prom | 8178 | 8178 | 104 | 健康（不许回归）|
| ts-zod | 2662 | 2662 | 36 | 健康（不许回归）|

> 本 worktree 无法验证改动后的 live 值（需部署）。host 部署后按 05 清单复测。
