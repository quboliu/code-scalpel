# 05 架构深化候选与闭环

## 文档信息

- Task ID：`202608122222-architecture-deepening-review`
- 需求标题：代码库架构深化体检
- 日期：2026-08-12
- 负责人：Codex

## 结论

本次先完成文档与真实项目对齐，再保留 6 个通过 deletion test 的架构候选。优先级以「已有用户数据风险 / 持久任务可恢复性 / accepted ADR 落地缺口」为主，不以文件大小为判据。

## 文档与远端对齐结果

- 根 `AGENTS.md` 与 `docs/agents/` 成为 issue tracker、triage labels 与领域读取规则的唯一真源；后端/前端旧路径只保留兼容指针。
- 根 `CONTEXT-MAP.md` 路由共享、后端、前端三份 canonical context；Studio 嵌套词表不再形成第四份定义。
- `Draft` 明确为状态/历史 API 别名，不虚构独立实体；Capture bundle 文档区分 ADR 0031 目标契约与当前尚未完整落地的实现。
- setup 指南、GOAL、onboarding、前端 README/CLAUDE 已改指真实 monorepo 结构，并移除会随代码增长漂移的路径、文件与测试计数。
- 私有 GitHub 仓库、Issues 与管理员权限已核实；五个 canonical triage labels 已在远端存在并独立回查。
- 审计此前 Agent 的 BUILD 迁移时发现：初始软链接被后续安全审计删除后，本地 npm/Next/gate 入口断路。现已改为 BUILD 内镜像工作区，`node_modules` 与 `.next` 在其内为实体目录；原 npm Interface、Git/OpenAPI 漂移判断与 CI/Docker 直达语义均保留，连续两次 production build 已验证依赖不再被清空。

## 1. Studio Document 内容生命周期 Module（推荐）

- **Files**：`frontend/src/lib/studio/contentCommit.ts`、`frontend/src/components/studio/StudioShell.tsx`、`frontend/src/__tests__/studio/loadFailureNoOverwrite.test.tsx`、`frontend/e2e/studio-st/COVERAGE.md`.
- **Problem**：`contentCommit.ts` 只定义类型；load generation、切 Document、写入资格、autosave、AI stream/final、flush 与 recovery 全部绑在 `StudioShell` Implementation。已有 D6/D7 数据覆盖事故证明这是一组不可分散的不变式。
- **Deletion test**：删除现有 `contentCommit.ts` 几乎不影响行为，证明它 shallow；删除目标 Module 则会迫使每个 Canvas 与写路径重新实现防覆盖、任务绑定与半成品禁写。
- **Solution**：让一个 Module 拥有 Document load/switch/write eligibility/commit/flush/recovery 的完整语义；Canvas 与 storage 只通过 Seam 供给 Adapter Implementation。
- **Benefits**：Locality 集中数据安全不变式；Leverage 覆盖 Markdown、DSL、Drawio、Excalidraw 及用户/AI 写入；以状态迁移 Interface 做单元契约矩阵，保留现有 ST 为真实路径验收。

## 2. Durable work lease 生命周期 Module

- **Files**：`backend/pkg/queue/postgres_queue.go`、`backend/pkg/generation/processor.go`、`backend/internal/models/generation_run.go`、`backend/pkg/artifact/processor.go`、`backend/pkg/paradigmextraction/queue.go`、`backend/pkg/hooks/processor.go`、`backend/pkg/worker/worker.go`.
- **Problem**：多个持久任务各自重写 claim/heartbeat/attempt/terminal/recovery。通用 Queue、Artifact 与 Paradigm extraction 有租约恢复，Generation run 只把 `pending` 改为 `running`，没有 lease、attempt 或 stale recovery；Hook 也被通用 recovery 显式排除。
- **Deletion test**：删掉任一局部 processor 不会降低其他 processor 的生命周期复杂度；删掉一个深的 work-lease Module，所有调用者都必须重建崩溃所有权、心跳、重试与终态化。
- **Solution**：抽出一个持久任务租约 Module，统一拥有 claim、heartbeat、cancellation、terminalization 与 stale recovery 不变式；Generation、Artifact、Paradigm、Hook 及 analysis 保留领域 Adapter。
- **Benefits**：Locality 集中失败语义；Leverage 覆盖多类 worker；以 Interface contract suite 加崩溃/重启 PostgreSQL integration test 代替各处不对等的局部测试。

## 3. Capture bundle Module

- **Files**：`frontend/src/lib/studio/captureBundle.ts`、`frontend/src/components/studio/AiPanel.tsx`、`frontend/src/lib/studio/drawAgent.ts`、`frontend/src/lib/studio/docCreation.ts`、`frontend/e2e/studio-st/f-annotation-ui.spec.ts`.
- **Problem**：Capture bundle 的 canonical 语义是 semantic + image + reference text + source 并集，但当前 Module 只是 DTO/bbox 映射；唯一生产调用构造空 bundle。真正的 family 分支、fail-loud、视觉能力、两类 transport 投影和标注消费都在 `AiPanel` Implementation。
- **Deletion test**：删除 `captureBundle.ts` 并内联空对象，真实 Canvas annotation 行为基本不变，证明现有 Module 未获得 Depth。
- **Solution**：让 Capture bundle Module 拥有一次 Canvas annotation 发给 AI 前的完整组装、验证、可用表示合并与 transport 投影；Document 与 Diagram 作为 Adapter。
- **Benefits**：Locality 集中 semantic resolution、visual capture 和 fail-loud；Leverage 覆盖所有 Canvas family；在此 Interface 做 family 表格契约测试，保留现有 ST 真实请求断言。
- **ADR**：直接落实 ADR 0031 semantic-first dual channel 及 A′ fail-loud，不重新选方向。

## 4. Unified asset lifecycle Module

- **Files**：`backend/pkg/assets/publish_pointer.go`、`backend/pkg/assets/scope.go`、`backend/pkg/assets/forkguard.go`、`backend/pkg/api/doccollection/publish_service.go`、`backend/pkg/api/doccollection/service.go`、`backend/pkg/api/diagramset/publish_service.go`、`backend/pkg/api/diagramset/service.go`.
- **Problem**：ADR 0019 要求 Publish/Unpublish/Fork 收敛到 `pkg/assets`，但 `PublishPointer` 只有 dummy 测试 Adapter，生产调用为零；Document 与 Diagram 仍分别编写锁、owner、快照、pointer、OCC 和 Fork 流程。
- **Deletion test**：删除 `publish_pointer.go`、dummy 测试和不可达的 event setter，生产 Publish/Unpublish 行为不变，证明该 hypothetical Seam shallow；反之 `Scope`/`ForkGuard` 有多生产调用，已赚得保留。
- **Solution**：让 asset lifecycle Module 真正拥有 Publish、Unpublish 与 Fork 的共通事务与不变式；Document 与 Diagram 成为首两个真实 Adapter，只保留冻结帧和类型限制。
- **Benefits**：Locality 集中快照发布与事件不变式；Leverage 先覆盖 Document/Diagram，再扩展范式等资产；两个真实 Adapter 共跑 lifecycle Interface contract，类型测试只锁定差异。
- **ADR**：这是完成 accepted ADR 0019，不是发明新模型。

## 5. Creation capability storage Module

- **Files**：`frontend/src/lib/studio/store.ts`、`frontend/src/lib/studio/realStore.ts`、`frontend/src/lib/studio/spaceStore.ts`、`frontend/src/components/studio/StudioShell.tsx`、`frontend/src/__tests__/studio/shell-upload-gating.test.tsx`.
- **Problem**：`StudioStore` 有 Real/Space/Mock 三个真实 Adapter，但 Interface 无法表达 capability；`StudioShell` 必须 `instanceof SpaceStudioStore` 才能上传，测试也 mock 具体类，Space Publish/Unpublish 则是静默 no-op。
- **Deletion test**：删除整个 `StudioStore` 会迫使 Shell 对三个 Adapter 重写 tree/content/mutation 分支，故 Module 值得保留；但删除 concrete check 后现有 Interface 无法表达 upload，证明尚浅。
- **Solution**：让 Creation capability storage Module 自己报告并执行当前 scope 可用操作；不支持的操作作为明确 capability 结果，不用 concrete class 检查或 no-op。
- **Benefits**：Locality 把 scope policy 留在 Adapter；Leverage 使 Studio/Space 共用一条调用路径；对三个 Adapter 跑 Interface contract，Shell 只 mock capability。
- **ADR**：保持 ADR 0032 的 Studio/Space 语义；不伪造 Space 独立 Publish。

## 6. HTTP contract Module

- **Files**：`backend/api/openapi.yaml`、`backend/scripts/check-openapi-drift.sh`、`backend/docs/api/README.md`、`frontend/openapi/openapi.yaml`、`frontend/src/lib/api-types.gen.ts`、`frontend/src/lib/api/types/`、`frontend/src/lib/studio/realStore.ts`.
- **Problem**：后端 21-path spec 与前端 221-path spec 同时充当契约权威来源；后端 gate 只验 spec path 存在及数量下限，不验 method/schema/frontend 副本。手写 DTO 仍有大量 `TODO(codegen)`，`realStore.publish()` 向 Diagram publish 发 `{}`，而 handler 必须收 `expected_version_no`。
- **Deletion test**：删除后端 21-path spec，业务调用复杂度不会回流，只是失去少量文档，证明当前 Module shallow；删除目标契约 Module 则会迫使 method/schema/enum/error/OCC 重新散落到 handler、client、type 与测试。
- **Solution**：建立一个 canonical HTTP contract Module，让前后端生成物与 conformance 验证成为 Adapter，逐领域迁移。
- **Benefits**：Locality 集中跨栈契约；Leverage 覆盖所有 HTTP 调用；增加 method/schema/request/response/error 双向 conformance 测试，不再以 path count 代替契约正确性。

## 未入选但已核对

- Composer Context Resolution：已有多生产调用者、领域类型与契约测试，Module 有 Depth。
- Unified Agent Harness：确有 options map 泄漏债，但当前 Harness 本身已跨多 surface 复用并有较完整测试；在上述数据安全与恢复性问题之后。
- Graph `Service` / `ReadModel`：文件大不等于 shallow；ADR 0023/0024/0028 对共享世界坐标、RelationshipPath 和 Visual view 事实源有强约束，本次没有足够运行证据证明重切 Module 能增加 Depth。

## 闭环状态

- 本任务未改业务 Implementation，也不启动已按迁移要求保持停止的 Code Scalpel 栈。
- 最终 `CS_GATE_SKIP_ST=1 make gate` 已通过：后端完整 gate、前端镜像回归、lint/typecheck/OpenAPI、223 个 Vitest files / 1536 tests 与 production build 均通过；Go 总覆盖率 47.2%（floor 45%）。Studio ST 仅因兼容文档改动且栈保持停止而明确跳过。
- 待提交内容按三组归档：运行边界迁移与 BUILD 前端闭环、此前其他 Agent 的架构评审档案、领域文档与项目事实对齐；推送前已确认远端 `main` 仍是本地基线 `70c35c78`。
- 架构实施仍未开始；下一步由用户选择一个候选，再进入 grilling，记录实际摩擦点，之后才设计具体 Interface 与实施切片。
