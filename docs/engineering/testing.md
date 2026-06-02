# 测试体系（单一入口）

> 本文件是 Code Scalpel 测试体系的**主索引**，与 [debugging.md](./debugging.md)、[docker.md](./docker.md) 同级工程纪律文档。
> 任何写测试、跑测试、改 CI 的人先读这里。设计决策全文见 [`agentic/tasks/202606011406-industrial-test-system/03-design.md`](../../agentic/tasks/202606011406-industrial-test-system/03-design.md)。

## 一、测试哲学（三条铁律）

1. **无 ground truth → 正确性 = 自洽 + 跨引擎对账 + 重构行为保持**
   语义分析没有「标准答案图谱」。我们不声称证明图谱绝对正确，只证明：结构自洽（不变量）、多引擎互相对得上、重构没意外改变行为。
2. **fail-closed，不许假绿**
   集成/e2e 测试被显式启用（`-tags=integration` / `CS_TEST_STACK=1`）却连不上依赖时，**`t.Fatal` 而非 `t.Skip`**。skip 只允许在「未启用」时。
3. **隔离栈用完即焚，绝不碰主栈**
   测试依赖走一次性隔离栈（tmpfs + 端口偏移 + 唯一 project），物理上碰不到主栈 `.data` 卷。护栏：无 `CS_TEST_STACK=1` 标记一律拒跑（防误连开发/生产库）。

## 二、测试分层（在哪、怎么跑）

| 层 | 位置 | 依赖 | 何时跑 | 怎么跑 |
| --- | --- | --- | --- | --- |
| **unit** | `pkg/**/*_test.go`、`internal/**`、`tests/graphtest/*_test.go` | 无（进程内） | PR 每次 | `make test-unit` / `go test ./pkg/... ./internal/... ./tests/graphtest/...` |
| **integration（dep-only）** | `tests/integration/`（canary、migration）、`tests/graphtest/graph_integration_test.go` | PG/Neo4j/Redis/MinIO 隔离栈 | PR | `make test-canary`（起栈+跑+焚栈） |
| **analyzer-integration** | （backlog）多语言 worker 哨兵 | 重引擎(Joern/SootUp/rust-analyzer) | nightly | 待建 |
| **e2e** | `tests/e2e/`（full_flow、mvp_gate） | 全栈(server+worker+依赖) | nightly | `make test-e2e`（需全栈，见下） |
| **agent-eval** | `tests/agent_evals/` | 无（确定性 grader） | PR | `go test ./tests/agent_evals/...` |
| **perf** | `docs/perf/benchmarks/`、各 `bench_test.go` | 分层 | 按需/nightly | `make bench` / `make bench-load` / `make capacity-*` |
| **前端** | `web/app/src/__tests__/` | 无（jsdom） | PR | `make test-frontend` |

## 三、命令速查

```bash
# 一次性隔离依赖栈（绝不碰主栈）
scripts/test-stack.sh up        # 起 PG/Neo4j/Redis/MinIO（tmpfs，端口 15432/17687/16379/19000）
eval "$(scripts/test-stack.sh env)"   # 导出 CS_TEST_STACK=1 + TEST_* 连接变量
scripts/test-stack.sh down      # 焚毁栈与卷

# 集成 canary（起栈+跑 dep-only integration+焚栈，一条龙）
make test-canary

# 单元 + 覆盖率
make test-unit
make test-coverage              # 生成 .tmp/coverage.html

# 手动跑某层（需先 up + eval env）
go test -tags=integration -run 'Canary|GraphLayer|Migration' ./tests/integration/... ./tests/graphtest/...
```

**build tags**：`integration`（需依赖栈）、`mvp_gate`（需全栈+预加载项目）。无 tag = unit。

## 四、项目专用测试工具

- **`tests/graphtest/`** — 语义产物（IR/图谱）契约断言库（**真北脊梁**）：
  - `CheckIR` / `AssertValidIR`：结构不变量（唯一 id / 无悬空边 / 类型有效 / vocab domain-range / 出度），复用 `pkg/graph/neo4j` 的 vocab 校验单一来源，纯函数 unit 可跑
  - `MustHaveNode` / `MustHaveEdge` / `MustNotHaveEdge`：contract facts（钉「接对对象」而非 counts 下界）
  - `CanonicalRelationTypes`：从 proto `EdgeType` 动态派生合法关系名（不硬编码）
  - `CountNodesByLabel` / `AssertRelationsCanonical` 等：图谱层（真 Neo4j）断言
  - 用法范例见 `tests/graphtest/graphtest_test.go`、`pkg/ir/converter_test.go`（Go）、`pkg/ir/java_converter_test.go`（Java）
- **`scripts/test-stack.sh` + `deployments/docker-compose.test-deps.yml`** — 一次性隔离依赖栈
- **`tests/testutil/`** — `RequireTestStack` fail-closed 护栏 + HTTP 测试客户端

## 五、CI 闸门

`.github/workflows/ci.yml`：
- **PR 门**：go-lint / go-test(`-race` + **覆盖率棘轮**) / agent-eval / go-build / frontend-check / **integration-deps**（起隔离栈跑 dep-only integration）
- **覆盖率棘轮**：`.github/coverage-floor`（当前 28）只升不降，跌破即红。提升覆盖后上调 floor 永久锁定。
- 现 CI 只在 push/PR 到 `main` 触发。

## 六、当前状态与 backlog

已落地（验证细节见 [04-verification.md](../../agentic/tasks/202606011406-industrial-test-system/04-verification.md)）：
- ✅ 隔离栈 + fail-closed canary（CI 地基）
- ✅ graphtest 契约库 + pkg/ir Go/Java converter 正确性测试
- ✅ 迁移测试（真实 schema 链）
- ✅ 覆盖率棘轮

Backlog（设计与路径见 [05-delivery.md](../../agentic/tasks/202606011406-industrial-test-system/05-delivery.md)）：
- ⬜ 多语言 worker contract 哨兵（需重引擎，nightly）
- ⬜ pipeline 失败模式 / 增量分析正确性 / 依赖 down 降级
- ⬜ 前端 Playwright smoke、全栈 nightly（需 CI build image）
- ⬜ 图谱语义正确性 oracle（源码对账 + 运行时 trace，挂起待单开）
- ⬜ testify + fixture loader
- ⬜ 迁移链抽 `database.MigratePostgres` 消除测试复刻漂移
- 🔎 待查：graphtest 抓到的 Java converter 悬空 CALLS 边（`cgnode:<id>` 无对应节点）
