# GTS 与 Code Scalpel 求职项目难度比较

验证补充：首次 `make gate` 在旧 BUILD 路径因权限不足退出；推送时发现远端已有 `5b3908d3` 构建目录修复，fetch 并 rebase 后再次执行，前端工作区测试和 Go 版本检查通过，但既有 `docs/onboarding/前端篇.md` 的两处 Workbench 命名未在允许列表中，命名门失败。未执行后续代码测试，不能声称完整质量门通过。远端改动不改变本轮核心比较依据；本次只提交评估文档，不顺带修改命名或构建配置。

需求是比较两个主力求职项目“做成有多难”，区分核心技术门槛、完整交付工作量与个人责任范围。现状分析基于当前 Code Scalpel README、共享与后端 CONTEXT、任务队列与 Agent 生命周期源码，以及工作区 GTS 的设计、allocator 源码与相关测试；简历依据为用户已确认继续使用的 `/home/xuntingmu/workspace/resumes-safe/26年09月/resume-backend.md`，不把它称为最新简历。比较方案采用同等可靠性目标下的机制分析，不按技术栈数量、代码量或无依据的数值评分排序。结论：当前 GTS 的核心正确性、并发时序与故障验证门槛更高，Code Scalpel 的领域跨度、异构语义集成和完整产品交付负担更大；若必须回答核心技术攻坚谁更难，判断为 GTS。GTS 需要处理旧 owner 失效、持久化成功但回执丢失、预留区间恢复、异步补充结果过期及 C/Go 生命周期；这些约束相互耦合。Code Scalpel 的实质难点包括多语言分析结果归一为 IR、图谱语义质量、任务认领与恢复、Agent 原始轨迹/输入投影和取消终态；不能贬为 CRUD，也不能从接入分析引擎推导为自研编译器或完整静态分析算法。两者都依赖已有基础设施：GTS 使用 embedded etcd，不把 Raft 本身的研发难度算作本项目成果。

对个人求职经历，九月简历中的 GTS 描述为接口集成、主备转换、客户端重连、状态恢复及工程交付，不能把当前独立 GTS 仓库的全部能力追溯归入原工作职责；Code Scalpel 描述了更完整的流水线与平台设计责任，因此可能更能体现个人系统设计覆盖面。本轮只新增评估与命令记录，没有业务代码改动；验证为静态阅读与文档范围检查，不重新运行服务、压测、LLM 或故障试验，不宣称重新确认运行质量或生产成熟度。源码锚点包括 GTS `src/core/allocator.c`、`docs/design.md`、`tests/test_allocator_async.c`，Code Scalpel `backend/pkg/queue/postgres_queue.go`、`backend/pkg/agent/session_lifecycle.go`、`backend/CONTEXT.md`。交付结论为有边界的相对难度判断，不是个人能力认证。
