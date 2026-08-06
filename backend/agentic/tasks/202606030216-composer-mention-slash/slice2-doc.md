# 切片 2（doc 表面）实施记录

task: 202606030216-composer-mention-slash
本文件补充 03-design.md，专记 doc 切片的需求 / 现状 / 设计 / 验证 / 交付。
切片 1（共享 Composer + draw 参考实现 + 冻结契约）已在 main，本切片在隔离 worktree 落地。

---

## 1. 需求摘要

把 doc 创作助手副栏（DocAiRail）的裸 textarea 换成共享 `<Composer>`，接入：
- `@` 引用 kind = **codeset / diagram_set / writing_paradigm**（doc 表面不含 diagram_paradigm）。
- `/` 命令 = 内置转控（/clear）+ doc skill（`skillCommandQuery={targetType:'document'}`，无 engine）。
- 与既有 doc 上下文机制（DocContextTray + DocContextValue）协调：composer 的 `@` 引用接管「挂源项目 / 模板 / 图集」，不丢失既有能力。
- 发送路径携带结构化 `references[]`（codeset/diagram_set/writing_paradigm）+ `command`（skill_slug），后端水合。

约束：加法式向后兼容、不碰共享 composer 组件、不碰 slice-1 drawchat 后端、不碰 docker / live stack。

---

## 2. 现状摘要

- 前端数据链：`DocAiRail.onSend(goal)` → `useDocCreationChat.send` → `api.docCreation.createPlan({goal, source_project_ids, document_template_version_id, plan_json.diagram_set_ids})` → 后端 `DocCreationPlan`。
- DocContextValue `{projects[], diagramSets[], template}` 由 `DocWorkbenchShell` 持有，映射到 `useDocCreationChat` 的 `sourceProjectIds / templateVersionId / diagramSetIds`，再进 createPlan。
- 关键事实：doc agent 是 **freeform 引擎**，`engine.RunSkillGlobal` 只把 `input["goal"]` 喂 LLM（见 agent_runner.go 注释 L186-187）。其它 input 字段（source_project_ids/template/diagram_set_ids）由后端在 `docAgentInput` / Plan 流程里转成证据工具或拌进 goal。
- doc context 三类与三个 reference kind **天然 1:1**：codeset↔source_project_ids、writing_paradigm↔document_template_version_id、diagram_set↔plan_json.diagram_set_ids。
- slice-1 已就绪可复用：共享 Composer 组件、`api.composer.candidates*` 候选 fetcher、`/agent/skills?target_type=document&scope=available` 过滤、drawchat `loadCommandSkillPrompt` 模式。

---

## 3. 设计决策

### 3.1 DocContextTray 协调选择 —— **退役 DocContextTray UI，数据连续性经映射保留**

- DocAiRail 内不再渲染 `DocContextTray`，改由共享 Composer 的 `@` 浮层 + 托盘承担「挂源项目 / 模板 / 图集」。
- 在 DocAiRail 边界做 **`DocContextValue` ↔ `ComposerReference[]` 双向映射**：
  - `codeset` ↔ `context.projects`、`diagram_set` ↔ `context.diagramSets`、`writing_paradigm` ↔ `context.template`（单选：新选的 writing_paradigm 覆盖旧的）。
  - composer 改 references → 回写 `onContextChange`；既有 `DocWorkbenchShell` / `useDocCreationChat` / createPlan 数据链**完全不动**，数据连续性保住。
- `DocContextTray.tsx` 组件文件保留（不删，避免破坏其它潜在引用 + 留回滚位），仅从 DocAiRail 卸载其 UI。
- 理由：三类上下文与三个 kind 1:1，映射零损耗；既有 Plan 链已 battle-tested，复用比新管线稳。

### 3.2 后端 resolver 选择 —— **doc-local resolver（非共享 helper）**

- 新增 `pkg/api/doccreation/references.go`，**不碰** drawchat/references.go。
- 为何 doc-local 而非抽共享 helper：drawchat 的 resolver 行为是「取正文限额 inline 进 system prompt」；doc 是 freeform 引擎、**没有独立 system prompt 入口**，正确做法是把三类 ref **映射到既有 Plan 字段**（codeset→source_project_ids、writing_paradigm→template_version_id、diagram_set→plan_json.diagram_set_ids），走既有 Plan 水合（证据工具 / goal 拌入）。两者水合语义根本不同，强抽共享 helper 反而会拖累 drawchat 已验证的纵切。任务也明确禁止本切片改 drawchat —— 故选 doc-local，convergence 留 follow-up。
- owner 校验 + 同 kind 字符串 + 复用既有 `validateSourceProjectIDs` / `validateTemplateVersion` / `validateDiagramSetIDsWithDB` 完成归属与预算（这些校验本就 owner-scoped）。
- `command.skill_slug`：新增 `loadCommandSkillPrompt`（镜像 drawchat），把 skill prompt 以「命令指令」段拌进 goal（arm-the-turn）。freeform 引擎只认 goal，故走 goal 注入。

### 3.3 冻结契约遵从

- 前端发出的 createPlan 请求新增可选字段：`references: [{kind,id,label?}]` + `command: {skill_slug?}`，kind 字符串严格用 `codeset` / `diagram_set` / `writing_paradigm`，与 §A.1 / §A.2 一致。
- 后端 `CreatePlanRequest` 新增 `References []doccreation.Reference` + `Command *CommandInvocation`，kind 常量复用同字符串。
- 全部加法式：老请求（只发 source_project_ids 等）不受影响；references 与显式字段并存时取并集。

---

## 5. 验证

见 commands.md。前端 `npx tsc --noEmit` + `npm run build`；后端 `go build ./...` + `go test ./pkg/api/doccreation/...`。
不碰 docker / live stack。
