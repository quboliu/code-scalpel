# 验证记录

## 第一批：Skill 与 Agent 生命周期

基线源码 `f24e4bb8`。实际使用本机 Go 工具链，测试使用 SQLite/httptest/scripted provider，不调用真实 LLM，不启动外部服务。

### 红色症状

- `TestSkillHTTPAccessIsActorScoped`：默认列表包含 `owner-private`，不符合 public∪own；scope/all 类入口纳入同一测试。
- `TestCancelSessionReturnsPersistedTerminalStatus`：已经 success 的会话 cancel 响应固定 `canceled`，与数据库不符。
- `TestSessionStore_CancelledCannotBeOverwritten`：cancel 后 running/success/failed 均错误返回 nil。
- `TestRunNativeLoop_CancelledDuringProduceCannotAnnounceSuccessOrError`：producer 内先取消，随后成功返回覆盖数据库和 SSE 为 success。
- `TestEngineCancelSession_CancelsInFlightProviderContext`：阻塞 provider 在取消后 1 秒仍收不到 ctx.Done；cleanup 释放旧运行。
- `TestBroadcasterFirstTerminalWins`：先终态再迟到事件，旧实现收到 3 个事件而非 1 个。

### 绿色结果

`GOTOOLCHAIN=local GOMAXPROCS=4 go test -p 2 -count=1 ./pkg/agent ./pkg/api/agent` 通过。

`GOTOOLCHAIN=local GOMAXPROCS=4 go test -race -p 2 -count=1 ./pkg/agent ./pkg/api/agent` 通过，包括并发退订/发送压力用例。

原 `TestRunCardStrategyStepsStopsWhenSessionCancelled` 过去明确断言取消变 failed；本次按用户确认的终态契约改为 canceled，不是删除回归覆盖。

### 尚未构成的证据

未验证跨实例即时取消、持久化事件回放、外部不可取消动作、真实 PG 故障及部署烟测；不声称生产可发布。取消仅合作式，数据库终态保护不等于工具 exactly-once。

## 项目质量门

`GOTOOLCHAIN=local GOMAXPROCS=4 make gate` 在命名检查失败：已有 `docs/onboarding/前端篇.md` 两行 Workbench 不在 allowlist。与前轮评估相同；未修改规则、未绕过 hook，后续完整质量门尚未运行。独立执行受影响包 vet/build，结果在最终交付补充。

## Diagram 切片

子代理第一轮复现 Composer 的 v2 草稿泄漏。主代理与独立复核继续追踪真实出口，发现 Market 直接读仓储、普通 Get/List 的无效发布指针、Fork 的回退草稿，均补测试而非只验辅助函数。

- `TestMarketPublicDiagramUsesPublishedSnapshot` 旧代码得到 draft-v2-secret，要求 published-v1。
- `TestListOmitsPublicNonOwnerDiagramWithoutValidPublishedSnapshot` 复现空指针/跨图指针泄漏。
- `TestForkRejectsPublicUserDiagramWithoutUsablePublishedSnapshot` 的 nil/foreign/missing 三例旧代码均返回 nil 错误，实际创建了不该创建的 Fork；修后全部拒绝。
- `TestAnonymousCannotUseZeroOwnerAsDraftAccess` 旧新模块将 anonymous==zero owner 当本人，读取 private 草稿；修后匿名仅 public scope，非内置无发布版拒绝。
- `TestOrchestratorDecomposeFailurePublishesStoredTerminal` 复现已 failed 无终态事件；修后失败、取消竞争及成功分支读取持久化终态发送，阶段间检查取消。

公开投影清空非 owner 的主表缩略图字段。独立 thumbnail 代理、完整安全审计与损坏行过滤后的分页 total 不在此次已完成保证中。

## 最终选定切片验证

工具链 `go1.27.0 linux/arm64`；项目声明 `1.25.11`，未声称完成声明工具链复测。

1. 八包完整 race 通过：`go test -race -p 2 -count=1 ./pkg/agent ./pkg/api/agent ./pkg/composerctx ./pkg/diagramvisibility ./pkg/api/doccreation ./pkg/api/diagramset ./pkg/api/market ./pkg/agent/contextmanager`。
2. 扩展 16 包普通回归通过：`go test -p 2 -count=1 ./pkg/queue ./pkg/worker ./pkg/routine/... ./pkg/assets ./pkg/api/doccollection ./pkg/agent/... ./pkg/composerctx ./pkg/diagramvisibility ./pkg/api/agent ./pkg/api/doccreation ./pkg/api/diagramset ./pkg/api/market`。
3. 所有本轮受影响核心包 `go vet -p 2` 通过；`go build -p 2 ./cmd/server ./cmd/worker ./cmd/analyze-runner` 通过。
4. `go test -p 2 -tags=integration -run '^$' ./tests/integration/...` 再次失败，仍是历史 `migration_test.go:122,173,174` 引用不存在的迁移函数/DocumentTemplate模型，未执行集成场景。
5. `git diff --check` 通过。没有启动任何 Docker 主栈、请求外部模型或更改 schema。

所有 Go 命令实际带 `GOTOOLCHAIN=local GOMAXPROCS=4`。质量门与集成编译失败保留，意味着本任务选定切片有验证证据，但不是全库通过或生产发布授权。
