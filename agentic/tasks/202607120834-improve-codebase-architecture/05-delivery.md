# 05 交付总结与闭环

## 文档信息

- Task ID：`202607120834-improve-codebase-architecture`
- 日期：2026-07-12
- 范围：后端架构只读分析
- 流程豁免：纯源码与运行门禁分析，不修改产品代码或配置

## 任务目标

依据 `CONTEXT.md`、已接受 ADR、源码、测试和运行产物，识别后端值得深化或删除的 Module。每项候选必须说明 Interface、Implementation、Seam、Adapter、Depth、Leverage、Locality、deletion test、测试面及 ADR 状态；本轮不提前设计具体 Interface。

## 总体结论

最高风险不是文件体量，而是多个 Interface 对同一领域不变量各自拥有一部分事实：Agent 上下文配对已出现 accepted ADR 的直接违例；资产 lifecycle 和公开 HTTP contract 则有多个权威来源；Document creation 的唯一 Repository Adapter 把数据库列知识扩散到 82-method Interface。下列候选按正确性风险和跨调用方回报排序。

## 深化候选

### 1. Agent contextmanager 成为唯一上下文 Module（最高优先级）

- **证据**：accepted ADR 0016 要求 compaction/windowing 不得拆开 `tool_use`/`tool_result`。持久历史由 `pkg/agent/contextmanager` 按完整 turn group 处理，live round 却另走 `ContextWindowManager`、四个 `CompactStrategy` Adapter 与 legacy token budget。`SnipStrategy` 会删除 error/empty `tool_result` 而保留对应 `tool_use`，`compact_test.go` 还明确期待 orphan。
- **Deletion test**：删除平行 live compaction Module 后，窗口、摘要、reactive compact 与 budget policy 可集中到 canonical contextmanager，重复阈值和不变量会消失，不会散回 caller。
- **深化方向**：让历史回放、live round、prompt-too-long、摘要与 budget 共用同一 invariant owner。所有 strategy Adapter 必须服从相同配对 contract，提升 Leverage 与 Locality。
- **测试面**：所有 Adapter 执行无 orphan contract matrix，并以真实 loop replay 验证。
- **ADR**：修复当前 Implementation 对 accepted ADR 0016 的直接偏离。

### 2. Unified Asset Core 拥有完整 Publish / Unpublish / Fork lifecycle

- **证据**：`pkg/assets/publish_pointer.go` 与 `forkguard.go` 的 Interface 暴露表名、列名、GORM transaction、update map 与 callback。DiagramSet、DocumentCollection、DiagramParadigm、Routine Adapter 仍分别重建公开快照、private copy、owner、血缘、锁和事件；只有部分 publish 路径发 `asset.published`。
- **Deletion test**：删除现有 `ForkGuard` 只会复制约 20 行查重 SQL，绝大多数 lifecycle 复杂度本来就在 caller，说明当前 Depth 很浅。
- **深化方向**：让 Unified Asset Core Module 拥有完整 lifecycle，类型 Adapter 只保留特有快照内容和附加动作。owner、幂等、public frame、血缘和 event 一次实现，增加 Leverage 与 Locality。
- **测试面**：共享 lifecycle contract matrix，加各资产类型特例。
- **ADR**：对齐 accepted ADR 0019，不扩大 Market v1 分期。

### 3. Document creation 领域状态转换 Module

- **证据**：`pkg/api/doccreation/repository.go` 有 82 个方法，唯一 Adapter 是 `gormRepository`；大量 wrapper 是一行 CRUD，`map[string]any` 把列名泄漏给 caller。39 个 `WithRepo` flow 仍消费巨型 Interface，测试多数依赖 SQLite/GORM，未取得注释承诺的无数据库 Leverage。
- **Deletion test**：删除 Repository Interface、保留唯一 GORM Adapter 后，大部分 wrapper 复杂度会消失而不会在第二个 Adapter 重现，符合“one adapter = hypothetical seam”。真正复杂度在 Proposal finalization、Current Revision draft 与 Plan materialization。
- **深化方向**：把原子持久化与 transaction 收进 Plan、Proposal、Revision 等已命名状态转换 Module，让 CRUD 成为 Implementation 细节，提高调用方 Leverage 和维护 Locality。
- **测试面**：以领域 Seam 做原子性、并发与失败注入，不再主要断言 SQLite 列 map。
- **ADR**：未发现冲突；必须保留 ADR 0010 的 attachment 原子 merge 等不变量。

### 4. 公开 HTTP contract Module

- **证据**：后端 `api/openapi.yaml` 仅 5 paths，前端 spec 有 236 paths，两者都自称单一真源。实际运行 `scripts/check-openapi-drift.sh` 得到 5 spec paths、floor 5、260 registered routes，仍通过；Implementation 只比较 path，不比较 method/schema、前端副本或生成物。Diagram publish 的 required OCC 字段已被前端手写 caller 违反。
- **Deletion test**：删除当前 5-path spec/gate，真实 contract 复杂度不会回到 caller，说明它没有隐藏 handler/DTO/前端 contract 知识。
- **深化方向**：用唯一 Seam 集中 operation、request/response schema、enum 与错误模式，让两端生成 Adapter 和 conformance tests 消费同一事实，提升跨栈 Leverage 与 Locality。
- **测试面**：method/schema、生成物漂移与真实响应 conformance。
- **ADR**：未发现 OpenAPI 相关 ADR 冲突。

### 5. Graph read-model facade

- **证据**：`pkg/graph/readmodel.Model` 是 22 个 reader 字段加 22 个 getter；Graph 再复制其中 18 个字段，并在约 25 处重复 readiness/error 检查。测试大量验证 getter identity 与 nil plumbing。
- **Deletion test**：直接删除 Model 会把 22 个 Neo4j Adapter constructor 推回 router、Worker、MCP 等 composition root，说明 Module 值得保留；但当前 Interface 与 Implementation 近乎一比一，Depth 仍浅。
- **深化方向**：让 facade 拥有 Adapter assembly、能力完整性与 read-model 行为，caller 不再先拆成 reader bag；统一 readiness 与错误模式，提升 Leverage 与 Locality。
- **测试面**：验证读模型行为与缺能力策略，不再以 getter identity 为主要 test surface。
- **ADR**：未发现冲突。

### 6. AnalysisRun lifecycle Module

- **证据**：Worker `Config` 要求 caller 认识队列、pool、S3、Analyzer、graph writer、lock、fingerprint、layout、artifact 等近 30 项；Implementation 另有 10 个 function hook。AnalysisRun 的 stage、lock、UpdateDecision、fingerprint 顺序、CAS 与失败终态散在 Worker 字段和 raw GORM 操作。
- **Deletion test**：删除当前 `fingerprint.go`、`incremental.go`、`lock.go` 浅文件只会把函数折回 executor；真正应深化的是完整 lifecycle。
- **深化方向**：把状态机、顺序约束与失败终态收进一个深 Module，Worker 只取 job 和调度后置轨。
- **测试面**：状态转换、fingerprint-before-completion、CAS 与跨库失败终态。
- **ADR**：方向对齐 ADR 0005，但该 ADR 仍是 `Proposed`；实施前必须先确认采纳状态。

## 删除候选

### legacy `/studio/assets` 浅 Module

该 Module 继续维护跨 Document/Diagram 聚合、旧 `doc` kind、排序与标签水合，但正式前端没有产品调用者。删除后没有 caller 需要承接复杂度，且领域语言回到 Document、DiagramSet、My Assets、Market 与 Studio Creation capability。此候选对齐 ADR 0013 R2 与 ADR 0032；实施前仍须确认外部消费者和弃用窗口。

## 风险、验证与闭环

- 没有修改 Go 源码、公开 contract、数据或部署状态，不需要回滚产品行为。
- 架构结论以源码/测试为主；公开 contract 另以实际 drift gate 运行产物验证。
- `git diff --check` 通过；改动范围只包含本任务 `commands.md` 与 `05-delivery.md`。
- 未运行 Go 测试：本轮无 Go 源码或运行行为变化，测试不能增加额外症状级证据。
- 本次分析任务已闭环；所有候选实施均刻意等待用户选择。
