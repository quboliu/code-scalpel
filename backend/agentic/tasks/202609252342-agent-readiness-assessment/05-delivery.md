# Agent 全链路生产成熟度评估

本轮为只读业务源码评估，基线 `70f71b87`，未修改业务代码、配置或知识库专题。结论：当前 Agent 是具备实质上下文治理和执行基础的产品化实现，但尚不能把整个链路称为经过验证的工业级生产系统。这里的判断面向多用户、含写工具、进程重启/依赖失败时仍需明确结果和安全约束的产品；不是要求每个单机内部工具都配多副本、Temporal 或全局 exactly-once。可考虑受控、低风险、有人监督的试用，但不构成上线许可。

## 已有基础

- ContextSession 已有原始轨迹、模型输入投影、完整工具配对、leaf CAS、持久化优先和每run预算：`pkg/agent/contextmanager/session.go:Record, Prepare`。
- 上轮修复了Skill actor scope、公开Diagram发布版读取；Agent Session 条件迁移与同进程合作式取消见 `pkg/agent/skill_access.go`、`session.go`、`session_lifecycle.go`。
- 有超时/步数/token预算、模型与工具指标、测试、Agent eval及A/B脚本，不应说“完全没有治理/评测”。`scripts/agent-eval/README.md`、`tests/agent_evals/graders.go` 是已有资产，但关键词/结构命中不是完整语义正确性证明。

## 生产阻断点及证据

| 主题 | 当前证据 | 工程影响 |
| --- | --- | --- |
| 受理到执行交接 | `pkg/agent/engine.go:RunAskWithContext` 创建Session后起Background goroutine | 状态持久化≠计算持久化；本链路未见完整lease/reconcile，使崩溃后的任务必定恢复或明确终结 |
| 工具副作用 | `pkg/agent/loop.go:executeNativeToolStepWithNum` 先dispatch，后RecordStep且忽略其error；`round.go`随后记录tool消息 | 动作已生效而回执缺失；现有非generation transient retry不能仅凭错误类型证明写入可安全重放 |
| 安全执行接入 | `engine.go:NewEngineWithRegistry` 初始化SafetyClassifier及默认RoleAdmin PermissionStore；`loop.go:NewAgentLoop`装Logging；`pkg/api/agent_runtime_builder.go`装ProjectAccess | 有权限/工具白名单防线，但“存在SafetyMiddleware”不等于生产链启用风险审批；需检查actor/参数/资源/审批及重放权限，而非只补提示词 |
| 多副本/任务树 | `session_lifecycle.go:bindSessionRun`内存map；`subagent_background.go:SpawnBackground`脱离parent ctx；`orchestrator.go:executeSubTask`经RunAsk启动 | 跨副本立即取消、父子停止/超时及恢复策略不完整；本机终态CAS不能包办 |
| 事件可靠性 | `broadcaster.go`内存订阅及256终态缓存，满channel丢旧事件 | 不是持久事件日志；应明确进度可丢、结果查询兜底，多副本如何路由 |
| 运营/容量/效果 | 有预算、metrics、eval脚本；本轮未检查出覆盖全产品的生产SLO、恢复、成本与质量达标证据 | 不能从组件存在或单测绿推导容量、答案质量及费用风险已达标 |

建议最小完善顺序：先明确工具副作用分类及服务端授权/审批，再定义崩溃后任务的恢复或失败收敛契约，补执行归属与取消路由，最后通过隔离故障矩阵、过载与效果评测验收。可以用PG持久待办和reconciler，不强制引入新基础设施；不支持安全重试的动作返回unknown/待核查，比盲目重放更合理。单副本产品也可以工业级，但不能让已受理任务无解释失踪；允许重启终止任务，也须可观察、可追溯且能安全决定重试。

## 验证边界与交付

本轮核对源码、装配调用链及上轮 `202609252312-agent-foundation/04-verification.md`，未重跑模型、压测或外栈故障。上轮16包普通回归、8包race和三二进制编译通过；旧命名门与迁移集成编译失败仍是已记录边界。阅读“engine_recovery_test”或ContextSession recovery不能推出完整进程崩溃续跑。没有给没有实验支撑的总分、SLO或上线承诺。按仓库豁免任务规范仅新增本记录与命令记录，精确提交推送，不纳入原有未跟踪文件。
