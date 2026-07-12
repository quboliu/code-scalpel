# 05 交付总结与闭环

## 文档信息

- Task ID：`202607120834-improve-codebase-architecture`
- 日期：2026-07-12
- 范围：正式前端及必要的跨栈 contract 对照

## 交付结论

本轮没有修改运行代码。已建立前端工程技能配置，并完成 Studio、Cards Graph 与公开 HTTP contract 的只读架构走查。下列候选按正确性风险、数据安全和跨调用方 Leverage 排序；具体 Interface 应在用户选定候选后另行设计。

## 深化候选

### 1. Draft content lifecycle Module（最高优先级）

- **证据**：`src/lib/studio/contentCommit.ts` 只有类型；真实 load/switch/autosave/retry/AI stream/write eligibility Implementation 分散在 `StudioShell.tsx` 的 refs、timers 与四条保存路径。`loadFailureNoOverwrite.test.tsx` 及 ST 的 D-1、D-3、D-6、D-7 已证明这是数据安全状态机。
- **Deletion test**：删除当前浅 Module 几乎没有行为消失；删除一个真正拥有 Draft 状态转换的 Module，则 caller 必须重建整套时序和 fail-closed 规则。
- **深化方向**：让同一 Interface 拥有加载代次、来源切换、可写资格、自动保存与失败恢复。这样所有 Canvas/AI 写入路径共享不变量，获得高 Leverage；状态与测试集中，获得高 Locality。
- **测试面**：直接覆盖状态转换矩阵，再保留真实 Studio 用户路径的 ST 回归。

### 2. 公开 HTTP contract Module（跨栈最高优先级）

- **证据**：后端 `api/openapi.yaml` 只有 5 paths，前端 `openapi/openapi.yaml` 有 236 paths，两者都自称单一真源；现有后端 gate 只比较 path。前端同时维护 generated types、手写 DTO、手写 path/body。`realStore.publish()` 对 Diagram 发送 `{}`，但前后端 contract 都要求 `expected_version_no`。
- **Deletion test**：删除当前后端 5-path spec，真实 contract 复杂度不会回到 caller，因为它从未被该 Module 隐藏；深化后的 Module 若删除，method/schema/enum/error 规则才会重新散回两端。
- **深化方向**：以唯一 Seam 集中 operation、request/response schema、enum 与错误模式，并让生成 Adapter 与 conformance tests 消费它。一次变更驱动两端，提升 Leverage 与 Locality。
- **测试面**：验证 method/schema、生成物漂移与真实响应 conformance，不再只计 path。

### 3. Capture bundle Module

- **证据**：`captureBundle.ts` 仅在一条 `AiPanel` 路径使用，转图表甚至传空 source/annotations；主 Diagram 路径与 Markdown 路径分别手组 annotation、reference、render/image。`studioEdit.ts` 永远发送空 images，`bboxOf` 也有重复 Implementation。
- **Deletion test**：删除现有 helper 只影响一个调用点，说明当前 Depth 浅；删除 canonical Capture bundle Module 会迫使多种 Canvas 与两条 AI transport 重建 union 规则。
- **深化方向**：让所有 Canvas Adapter 产出同一 additive Capture bundle，再由 vision/no-vision transport Adapter 投影；保留 `CONTEXT.md` 定义的无视觉 floor。
- **测试面**：按 Markdown、DSL diagram、visual board 及 vision capability 做共同 contract suite。

### 4. Creation capability storage Module

- **证据**：`StudioStore` 有 real/mock/Space 三个真实 Adapter，但 Interface 泄漏 `documents.id | diagram_sets.id`、`spacePath` 与 `spaceFileKind`；`StudioShell` 通过 `instanceof SpaceStudioStore` 才上传，Space publish/unpublish 是静默无操作。`realStore` 另造 transport 与 DTO，绕过共享 `ApiError`。
- **Deletion test**：删除整个 Store 会把 tree/content/publish 分派推回 caller，说明 Seam 值得保留；删除 `realStore` 局部 transport 则复杂度不会重现，说明该层是浅 pass-through。
- **深化方向**：把 scope capability、Document/Diagram lifecycle 前置条件、类型映射与共享 transport 收进 Module；保留三种权威存储 Adapter，不让 caller 识别具体 Adapter。
- **测试面**：三 Adapter 共用 contract suite，并补 Diagram publish OCC、错误传播与 capability 对等。

### 5. Cards UA graph source intake Module

- **证据**：Code、Domain、Knowledge 三个 source Module 分别为 261、263、263 行；endpoint fallback、404/501/204、错误读取、JSON 解析与 issue 映射同构，`CardsGraphPage` 仍分别编排状态。
- **Deletion test**：删除共同 intake Module 后，三个 Adapter 会各自重建约 200 行 transport/error 规则，因此这是有真实 Depth 潜力的 Seam。
- **深化方向**：集中 transport 与状态 Interface，只保留三种 payload/diagnostic 转换 Adapter。共同规则一次实现，为三种 Graph View Variant 提供 Leverage 与 Locality。
- **测试面**：共同 Interface 测状态矩阵，各 Adapter 只测领域 payload 与 diagnostic 差异。

### 6. Cards graph-mode projection Seam

- **证据**：三个 Canvas 已是 Adapter，但 988 行 `CardsGraphView` 仍分散 selection、tour、失效清理、可见性与 Canvas 分发。Search 与 reveal 已有较深 Module，反证剩余 mode 规则缺乏 Locality。
- **Deletion test**：删除 mode 字符串只会制造更多分支；删除集中 projection Module 则上述规则会重新散回 View。
- **深化方向**：集中每个 Graph View Variant 的 projection 行为，保留现有深 Canvas Adapter。
- **测试面**：对 structural/domain/knowledge Adapter 执行同一 mode contract suite。

## 删除候选

### legacy `/studio/assets` 浅 Module

正式前端没有 `api.studio` 产品调用者，`studio.assetType` 只有注册和 registry 单测。删除 `StudioAsset` client/runtime extension 后，没有 caller 需要承接跨 Document/Diagram 聚合复杂度。它把 Studio 误表述为资产目录，与 Studio Creation capability 及后端 ADR 0013、0032 冲突。实施前仍须确认外部消费者和弃用窗口。

## ADR 与路由风险

现有 `/codesets/[id]/graph?view=...` Implementation 与后端 ADR 0028 记录的 canonical `/codesets/[id]?tab=visual&visual=...` 不一致；根页目前不消费 canonical 参数。这是未完成 cutover，应先解决决策与迁移状态，不能在旧路由语义上继续深化新行为。

## 配置变更

- `CLAUDE.md` 新增 `Agent skills` 索引。
- 新增 `CONTEXT-MAP.md`，登记 Studio context。
- 新增 `docs/agents/issue-tracker.md`、`triage-labels.md`、`domain.md`。

## 风险与回滚

运行风险为零：没有产品源码、公开 contract、数据或部署改动。若需回滚 agent 配置，删除上述四个新文件并移除 `CLAUDE.md` 的 `Agent skills` 区块即可；任务记录保留作为审计证据。

## 验收状态

- AC-1：完成；`CLAUDE.md`、`CONTEXT-MAP.md`、三份 `docs/agents` 文档及 Studio context 引用均存在且一致。
- AC-2：完成。
- AC-3：完成。
- AC-4：完成；三路走查、主代理调用与失败命令均已合并进 `commands.md`，临时账本已删除。

## 验证证据

- `git diff --check`：通过。
- 配置引用门禁：通过；`CONTEXT-MAP.md` 指向的 Studio context 和三份 agent 文档均存在。
- 改动范围门禁：通过；只涉及 agent 配置与本任务文档，没有产品源码变化。
- 未运行前端测试或 Studio ST：本轮无运行代码、公开 contract 或 Studio 行为变化，测试不能增加额外症状级证据。

本次分析与配置任务已闭环；候选实施刻意留待用户选择。
