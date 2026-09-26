# 现状分析

基线 `f24e4bb8`，业务源码与先前评估 `2682d602` 相同。已读取根及后端 AGENTS/CONTEXT、ADR 0013/0016/0019、测试及调试规范。

1. `pkg/api/agent/handler.go`：无参数 ListSkills 全量查询；GetSkill、RunSkill 按 slug 读取没有 actor scope。`pkg/agent/session.go` 已有 SkillFilter.UserID 和资产 Scope 可复用；需保留 public 与 owner 两种合法访问。
2. `pkg/composerctx/resolver.go:lookupVisibleDiagramSet` 与 `pkg/api/doccreation/repository_gorm.go:FindVisibleDiagramSetSummary`：对象可见性检查后读取当前 source；正常 Diagram 展示另有发布快照投影。需确认模型的 published version 指针并统一 fail-closed 读取。
3. `SessionStore.SetRunning/SetSuccess/SetFailed` 按 ID 无条件更新，`SetCancelled` 虽限制 active 但其他写者可覆盖。`round.go` 取消分支写 failed；成功事件忽略落库结果。
4. Engine 多个异步入口通过 Background 启动，CancelSession 只落库；请求断开不应自动终止异步任务，但同进程用户取消也不应无效。原代码已有 MaxTimeout，不应评价为无限运行。
5. 策略执行、native loop、子 Agent/编排还有状态调用点，改公共写方法需验证这些调用者；跨实例取消仍通过数据库检查点，未建立广播总线。

已知基线验证障碍：旧 integration migration test 引用已删除类型；命名 gate 有两处历史 onboarding 文档命中。它们不会被伪装成这轮引入或自动修复。

本文件记录选定复现对象，不把它们当成已动态复现。红绿结果随后写入 04-verification。
