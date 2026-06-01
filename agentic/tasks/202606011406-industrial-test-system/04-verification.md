# 04 部署与验证

## 切片 0：CI 起隔离依赖 + fail-closed canary（已验证闭环）

### 变更文件
- `deployments/docker-compose.test-deps.yml`（新）：tmpfs 隔离依赖栈，端口偏移
- `scripts/test-stack.sh`（新）：`up|down|env`
- `tests/testutil/stack.go`（新）：`RequireTestStack` fail-closed 护栏 + env helpers
- `tests/integration/canary_test.go`（新）：四依赖真实往返 canary
- `.github/workflows/ci.yml`：新增 `integration-canary` job
- `Makefile`：新增 `test-canary` target

### 验证证据（症状级，非"代码能跑"）

| 验证项 | 命令 | 期望 | 实际 |
| --- | --- | --- | --- |
| fail-closed 护栏 | `env -u CS_TEST_STACK go test -tags=integration -run TestCanary_TestStack ./tests/integration/...` | FAIL 拒跑（非 skip） | **FAIL**：`refusing to run: CS_TEST_STACK=1 is required...` ✅ |
| 隔离栈起栈 | `scripts/test-stack.sh up` | 四依赖 healthy、独立 network/容器名 | 4 容器 `cs-test-deps-*` 全 Healthy ✅ |
| canary 正向 | `eval "$(scripts/test-stack.sh env)"; go test -tags=integration -run Canary -v ./tests/integration/...` | 四子测试全 PASS | **PASS**：postgres/neo4j/redis/minio roundtrip 全绿（0.747s）✅ |
| 焚毁干净 | `scripts/test-stack.sh down` | 容器+卷+network 全删，零残留 | `cs-test-deps-*` 残留为空 ✅ |
| 主栈无恙 | `docker ps --filter name=codescalpel-postgres` | 主栈未被动 | `codescalpel-postgres Up 7 hours (healthy)` 未重启 ✅ |

### 结论
切片 0 达成「让高层测试从『写了被 skip』变为『CI 真跑且 fail-closed 见红绿』」这一最高杠杆地基目标，且物理隔离纪律（tmpfs + 端口偏移 + 独立 project）经实测对主栈零影响。

---

## 切片 1：testutil fail-closed（已验证）

| 验证项 | 结果 |
| --- | --- |
| NewClient 加 RequireTestStack 护栏 + 不可达改 t.Fatal | `go vet ./tests/testutil/... ./tests/e2e/...` 编译通过 ✅ |
| 废除「默认连 localhost:8080 主栈」隐患 | e2e 现在必须显式 CS_TEST_STACK=1 才跑，日常 shell 不会误连主栈 ✅ |

## 切片 2：graphtest 契约库 + pkg/ir 测试（已验证）

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| graphtest IR 层自测 | `go test -count=1 ./tests/graphtest/...` | 11 测试全 PASS ✅ |
| graphtest 图谱层真 Neo4j | 隔离栈 + `go test -tags=integration -run GraphLayer ./tests/graphtest/...` | CountNodes/CountEdges/DistinctRelationTypes/RelationsCanonical 全 PASS ✅ |
| pkg/ir GoConverter contract | `go test -count=1 ./pkg/ir/...`（独立跑，不信 codex） | TestGoConverter_ToIR PASS：IR 良构 + main/helper 节点 + main--CALLS-->helper 边 ✅ |
| codex 越界检查 | `git status` | codex 只新建 converter_test.go，未动其他文件 ✅ |

## 切片 6：覆盖率棘轮（已验证）

| 验证项 | 结果 |
| --- | --- |
| 实测基线 | `go test -coverprofile ./pkg/... ./internal/...` total = **28.9%**，floor 设 28（留 0.9 浮动） |
| 棘轮逻辑 | cov=28.9 放行 / cov=27 挡住 / cov=28 边界放行 ✅ |
| 10% warning → floor 硬门 | ci.yml `Coverage ratchet (only goes up)`，跌破 floor 即 `exit 1` ✅ |
| ci.yml 语法 | `yaml.safe_load` OK ✅ |

## 切片 5：迁移测试（已验证）

| 验证项 | 结果 |
| --- | --- |
| 测真实 schema 链（非孤儿 sql） | 复刻 cmd/server/main.go 的 Connect+bootstrap pre+AutoMigrate+bootstrap post+vector align，逐条与生产对照吻合 ✅ |
| 起栈真跑 | `TestMigration_RealSchemaChain` PASS（隔离栈，0.70s）✅ |
| 幂等 | 迁移链跑两次不报错 ✅ |
| schema 断言 | 50 个生产表存在 + vector/ltree 扩展可用 + 关键 ltree/blob 索引存在 ✅ |
| 孤儿 sql 审计 | `migrations/*.sql` 确认无 runner，结论：不暗中执行、不删、应接线或迁入 Go 链 ✅ |
| Claude review 抓错 | codex 硬编码 `productionEmbeddingDimensions=1536` 误导（生产由 cfg.Embedding.Dimensions 决定，可为 1024）→ 改名 `testEmbeddingDimensions` + 注释 ✅ |
| 已知 caveat | 测试**复刻**而非复用生产迁移链 → 漂移风险；后续应把 main.go Postgres 段抽成 `database.MigratePostgres(db)` 供生产/测试共用（backlog） |

## 最终 CI 模拟全量验证（整体闭环）

一次性模拟 PR 门会跑的核心，全绿：

| 阶段 | 命令 | 结果 |
| --- | --- | --- |
| build 未破坏 | `go build ./cmd/server ./cmd/worker ./cmd/cli` | BUILD OK ✅ |
| unit | `go test ./pkg/ir/... ./tests/graphtest/...` | 全 ok（Go+Java converter + graphtest 自测）✅ |
| integration 全量 dep-only | 起隔离栈 + `-run 'Canary\|GraphLayer\|Migration'` ./tests/integration/... ./tests/graphtest/... | 全 ok，起停干净 ✅ |

## 远端 CI 说明
ci.yml 仅在 push/PR 到 main 时触发；当前 feat 分支已 push 但未开 PR，故 integration-deps job 暂未在远端跑——本地已起隔离栈症状级验证全部通过。开 PR 即触发远端验证。
