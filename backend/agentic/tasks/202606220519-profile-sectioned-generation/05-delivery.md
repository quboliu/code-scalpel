# 05 交付总结与闭环

> task：202606220519-profile-sectioned-generation（profile 切片3，含重构）。状态：**已闭环**（live 坐实，含代码块丰富度）。

## 一、变更（重构生成内核）

- **新增 `pkg/artifact/profile_compose.go`**：`profileComposer` + 声明式 `sectionSpec`（8 节，映射既有契约），每节只喂本节证据/源码/图，**有界并发（maxConc=3）聚焦生成**，单节 fail-open，确定性有序装配。架构图按节**确定性附图**（保切片1「不靠 LLM 画」保证）；源码路由 flows/deepdive/questions（切片2）；paradigm.Body 作每节风格指引（修我引入的范式被忽略回归）。
- **`ProfileHandler.Handle` 重构变薄**：加载依赖 → `Compose` → publish；`meta.generation` 取代旧 `harness.direct_completion`。
- **删 dead code（不留屎山）**：`buildProfilePrompt`、`injectArchitectureDiagram`、`architectureDiagramSection` + 其测试；`formatProjectEvidence` 保留（DiagramHandler 仍用）。
- **测试**：orchestrator 测试改分章节断言；`fakeTextGenerationProvider` 加锁（并发调用）、`fakeSpacePublisher` 捕获产物；`-race` 通过。

## 二、效果（逻辑性/丰富度杠杆）

profile 从「单轮一锅烩大 prompt」→ **8 节聚焦生成 + 确定性装配**。每节只看相关证据/源码，连贯不重复；体量 13KB→25.6KB（≈2×）。这是相对 zread/codewiki 的**逻辑性**核心升级，且把切片1（图）/切片2（源码）从 bolt-on 升级为 composer 的一等结构化输入。

## 三、闭环验收

- 单元 + 重构回归：`go test -race` + 全仓 build/vet 通过；dead code 清零。
- live（dogfood 重生成）：`generation{mode:sectioned, sections_produced:8, failed:[]}`；产物 8 节按 canonical 序、架构图在架构节内、**6 个 ```go 真实代码块 + 13 处 file:line、0 /tmp 泄漏**、25.6KB；大纲树契约不破。

## 四、遗留 / 后续

- **自适应大纲**（planner pass 按项目动态定章节/深挖模块）未做——当前章节结构固定（与默认 paradigm 一致）；自定义 paradigm 仅风格生效、结构不变。留作后续。
- 成本：8 次 LLM 调用/profile（并发 3）；profile 偶发生成，商业级质量优先，可接受。
- 主线后续：切片4（流程时序图）、切片5（前端深链导航）；图谱质量 backlog（Go source-scoping + A7 相对化、insights UI 外部依赖伪包）。

## 五、对主线

profile 三大能力已接通其三：**图谱出图（切片1）+ 读真实源码（切片2）+ 分章节逻辑骨架（切片3）**。门面从"幼稚单篇"升到"分章、图文并茂、引用真实代码"的对标级形态。
