# Go 与系统设计学习适配性评估交付

## 任务目标

评估 Code Scalpel 是否适合作为 Go 工程能力与系统设计的主学习项目。本任务只读正式单仓库，未修改产品代码、配置或数据。

## 结论

**有必要把这个项目的两条核心纵向链路吃透，但不应以“吃透整个仓库”作为面试前置条件。**

后端已达 1,162 个 Go 文件、223,240 行 Go 代码；剔除测试与 Protobuf 生成文件后，生产 Go 代码约 153,783 行。完整吃透会成为无边界的学习项目，挤占数据库基础、Go 基础与算法训练。

建议优先吃透：

1. **代码分析任务链**：API 建 Job → PostgreSQL 持久队列 → `LISTEN/NOTIFY` 唤醒 → `FOR UPDATE SKIP LOCKED` 领取 → worker pool → heartbeat/retry/stale recovery → 子进程沙箱 → IR → Neo4j 增量写入。这是 Go、PostgreSQL、并发、进程、任务可靠性和最终一致性的最佳主链。
2. **Agent 执行链**：HTTP/SSE → Engine → AgentLoop → Tool/Skill 路由 → ContextManager → Conversation/Session/Step 持久化 → 取消与恢复边界。这条链用来承接 Agent 差异化，并训练如何批判“持久状态”与“durable execution”的区别。

项目不应被当成标准答案背诵。已有明确工程欠账：API composition root 偏胖、Graph adapter 泄漏；Agent run 仍在 API 进程内 goroutine 执行，不具备跨重启续跑；PostgreSQL 与 Neo4j 写入是顺序写与重试，不是跨库原子事务；Worker 失败路径仍有缺口。学习时应能说明现状、取舍、失败窗口与改进方案。

## 验证

- 实测统计后端 Go 代码规模与包分布。
- 直接阅读 Job、PostgreSQL queue、listener、worker pool、sandbox、增量分析与 Neo4j writer 源码。
- 直接阅读 Agent Engine 与现有架构审计材料，并与当前源码交叉核对。
- `go test -count=1 ./pkg/queue ./pkg/worker ./pkg/agent/... ./pkg/api/... ./internal/migrate ./internal/database` 通过。
- `go test -race -count=1 ./pkg/queue ./pkg/worker ./pkg/agent/...` 通过。
- 未运行真实依赖栈、LLM 任务或故障注入，因此不声称已证明端到端可靠性。

## 交付边界

本任务仅新增这份交付摘要与同目录命令记录；仓库中原有未跟踪目录与根 `commands.md` 未被修改。未提交、未推送。

## 后续评估：部署、流量与分发

如果将 Code Scalpel 作为面试主项目，建议做一次**可复现的本地或单区域真实部署**，并完成合成负载、多 worker 分发、故障注入与指标采集。这比继续增加功能更能将项目转化为个人能力。

不需要先暴露到公网或伪造真实用户规模。本项目是异步重任务系统，应把 API 入口 QPS 与队列等待、任务吞吐、成功/重试率、worker 并发度、分析时延及图写入时延分开测量。重点验证 `SKIP LOCKED` 竞争领取、心跳/过期恢复、重复执行与幂等、背压、SSE 跨实例边界，以及 PostgreSQL 与 Neo4j 部分成功的故障窗口。

部署本身不等于系统设计能力；有效交付应包括拓扑图、负载模型、压测脚本、指标与瓶颈证据、故障矩阵、优化前后对比和边界说明。只有这些证据完整，才能在简历中客观陈述“在指定资源和合成负载下”的实测结果，不应冒充生产流量。

后续已在相邻求职复盘仓库落盘一份可执行方案，明确以单机 Go 链路为第一阶段，将当前 7 vCPU / 15.6 GiB 主机限定为精简实验环境，推荐 16 vCPU / 64 GiB / 300 GiB NVMe 作为正式单机容量基线。多机仅在单机数据证明负载生成器、网络或宿主机成为限制后进行。本轮只做了只读盘点与文档交付，未启停、扩缩或故障注入任何容器。
