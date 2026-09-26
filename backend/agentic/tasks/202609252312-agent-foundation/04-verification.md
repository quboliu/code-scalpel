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

子代理第一轮已复现 Composer 的 v2 草稿泄漏，引用路径测试转绿。主代理与独立复核随后指出 Market 独立读取仍遗漏、普通 Get/List 发布指针校验不足；已要求补真实出口测试。**本段写入时，B 切片尚未最终验收，不能因其他包已绿就算全部完成。**
