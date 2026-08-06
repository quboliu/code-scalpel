# 03 方案设计：artifact 架构图生成接入渲染校验门 + 脏数据回填

- Task ID: `202607090240-artifact-diagram-validation`
- 分支/worktree: `fix/artifact-diagram-validation`（基于 `feat/studio-nodes` @ 49785e4）
- 级别: A（后端生成管线 + 数据回填）
- 来源: 用户报告 diagram-sets 部分图「Diagram preview unavailable」；组长运行时取证

## 根因（已实测坐实）

库里 188 张 mermaid 图有 **6 张 parse 失败，全是 `ai_generated` 的「架构总览图」**，三种坏法：① 3 张源码混入 ` ```mermaid ` 代码围栏；② 1 张空源码；③ 2 张 LLM 真语法错（`subGRAPH` 大小写错、`style` 保留字当节点 id）。

这些图由 `pkg/artifact/handlers.go` 的 diagram handler 自动生成（`:729-746`）：
```
单发 h.provider.Complete → normalizeMermaidSource(正则抽围栏,:831) → PublishDiagram 存库
```
`normalizeMermaidSource` 是**启发式字符串清理器，不是校验器**：正则只认成对闭合的 ```...```，LLM 吐出没闭合/位置怪的围栏就原样放过；打错字/保留字它不看；**全程无「真实渲染校验」**。而代码库**已有正解**——`pkg/agent/tools/drawtools/source_repair.go` 的 `completeGeneralSourceWithRepair`（生成→`diagramsets.ValidateEngineSource` 真实渲染校验→喂错误修一次→再校验），artifact 这条路径没用它。

## 可复用的既有积木

- `diagramsets.ValidateEngineSource(ctx, engine, source string) error`（`pkg/diagramsets/thumbnail.go:179`）：走渲染 sidecar 真实校验。返回 nil / `ErrRenderBackendUnavailable`（后端不可达，应 fail-open 跳过）/ 真实语法错。
- `pkg/artifact/mermaid.go` 的 `buildPackageGraphMermaid(evidence, opts)`：**确定性**从图谱证据画 mermaid，输出严格转义、**永远合法**，无边时返回 `(_, false)`。已在 handler 上下文可拿到 `evidence`。
- `pkg/artifact/handlers.go` 现有 `normalizeMermaidSource`、diagram handler 的 `evidence` / `h.provider`(TextGenerationProvider) / `h.diagrams`(DiagramPublisher)。

## 总护栏（硬约束）

- **走根本解**：让「未渲染校验的图不入库」，不做前端事后隐藏。复用既有门思路，不复制 drawtools 那份（provider 类型不同），在 artifact 包内实现等价门。
- **不碰前端、不碰 docker live stack、不 push**（组长统一 review + 部署）。
- 回填**不在迁移/脚本里调 LLM**（不确定、慢、有成本）；用确定性手段。
- `go build ./...` + `go vet` + 相关包 `go test` 必须过。

## Part A：根治——artifact 图生成接入校验门（防未来坏图）

在 `pkg/artifact` 内新增 `generateValidatedMermaid`（或等价私有函数），diagram handler 改调它。流程：

1. **生成**：`h.provider.Complete(...)`（system/user prompt 不变）→ `normalizeMermaidSource`。
2. **校验**：`diagramsets.ValidateEngineSource(ctx, "mermaid", source)`。
   - `nil` → 接受，mode=`llm`。
   - `ErrRenderBackendUnavailable` → 跳过校验接受（fail-open，与 drawtools 一致，别因 sidecar 抖动卡住），mode=`llm_unvalidated`。
   - 真实错误 → 进修复。
3. **修复一次**：构造修复 prompt（把校验错误 + 上一版源码喂回，要求「只输出修复后完整 mermaid，不要围栏」）→ `Complete` → `normalizeMermaidSource` → 再 `ValidateEngineSource`。通过则 mode=`llm_repaired`。
4. **确定性 fallback（关键，保证永不失败）**：修复后仍真实错误 → 用 `buildPackageGraphMermaid(evidence, defaultMermaidOptions())`。
   - 返回 ok → 取 `.Block`，**走 `normalizeMermaidSource` 剥掉它自带的 ```mermaid 围栏**后作为 source，mode=`deterministic_fallback`。
   - 返回 false（无图谱边）→ 用最小合法占位 `flowchart TD\n  A["<项目名>"] --> B["模块视图"]`，mode=`placeholder`。（此两者本身即合法，可跳过再校验或再校验一次以自洽。）
5. **只 Publish 最终校验通过的 source**。在 handler 的 `Meta.diagram` 里记录 `validation_mode`（llm/llm_repaired/deterministic_fallback/placeholder/llm_unvalidated）供观测。

**顺带加固 `normalizeMermaidSource`**：把「只抽一对闭合围栏」改成「剥掉源码里**所有** ` ``` ` 代码围栏标记 + 去掉重复的前导 `flowchart/graph` 头行」，从字符串层面先消化掉围栏类脏输入（模式 ①），与校验门互补。保持现有 empty→占位、无 flowchart 头则补 `flowchart TD` 的行为。

## Part B：回填——修好现有 6 张脏数据（幂等、确定性、诚实）

新增一次性回填（迁移 `internal/migrate` 或 `cmd/` 下 admin 子命令，codex 按依赖可得性选；能拿到 diagramsets 仓储 + 渲染校验即可）：

1. 列出 `source_kind=ai_generated` 且 `engine=mermaid` 的图。
2. 逐个 `ValidateEngineSource` 校验。通过的跳过（幂等）。
3. 失败的：先跑**加固版 `normalizeMermaidSource`**（剥所有围栏 + 去重前导头）→ 再校验。
   - 通过 → 更新 source（新版本 / bump version），日志记 `salvaged`。
4. 仍失败的（如 `subGRAPH`/`style` 真语法错）：
   - 若回填上下文能拿到该项目图谱证据 → 用 `buildPackageGraphMermaid` 确定性重画，校验通过则替换，日志 `regenerated_deterministic`。
   - 否则把该图 `thumbnail_status` 置为终态失败值（诚实暴露「不可渲染」而非静默坏图）+ 日志记 id 待下次分析重生；**绝不伪造假图**。
5. 全程**不调 LLM**；可重复执行。

**目标**：回填后重扫，`ai_generated` mermaid 图要么能渲染，要么被诚实标记为失败——**没有静默坏图**。3 张围栏图应被 salvage 修好；空图走占位；2 张 typo 图走确定性重画或诚实标记。

## 测试

- `generateValidatedMermaid` 单测（用可注入的 fake provider + fake validator）：合法源→llm；首校验失败+修复通过→llm_repaired；修复仍失败→deterministic_fallback（用 fake evidence 有边）；无边→placeholder；validator 报 unavailable→跳过接受。断言最终 source 一定通过校验（或来自确定性/占位）。
- 加固版 `normalizeMermaidSource` 单测：混入围栏/重复头/空/无头各用例→输出可被 mermaid 接受的干净源（用现有 mermaid 静态断言或 fake validator）。
- 回填幂等性单测：对含围栏/typo/空/合法的样本集跑两遍，第二遍无变更；salvage/标记路径覆盖。

## 验证（04 记录）

- `go build ./...` / `go vet` / `go test ./pkg/artifact/... ./pkg/diagramsets/... ./internal/migrate/...`（相关）通过。
- 组长会重建 server 部署后复扫全量 mermaid 图 parse 成功率（整改前 6 失败 → 目标 0 静默坏图），并触发一次真实 artifact 生成确认新图走门。

## 回滚

- Part A：generateValidatedMermaid 是 handler 内替换，可回退旧单发逻辑（但旧逻辑即 bug 源）。
- Part B：回填只改坏图 source / status，幂等；保留原 source 快照（版本历史）便于回溯。

## 交付

- commit（`fix(artifact): 图生成接入渲染校验门` + `chore(artifact): 回填不可渲染的历史图`），华文正文，`task: 202607090240-artifact-diagram-validation` footer。补 04/05/commands。**不 push**。
