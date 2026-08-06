# 03 方案设计（多轮迭代细修）

- Task ID: 202605311125-doc-multiturn-refine
- 级别: A（前端为主，doc workbench 对话增强）
- 角色: Claude 定方向 + 质量把关；codex（gpt-5.5 xhigh）实施。

## 目标

让用户在同一对话里对 AI 提案**连续细修**（"再短一点"/"换个说法"/"加个例子"/"更正式些"），AI 在**上一版提案的基础上**调整，而不是每条指令都从零重生成、丢上下文。

## 必须遵守的事实约束（不可违背，否则跑偏）

1. **引擎只把 `input.goal` 喂给 LLM**（freeform skill，见 `pkg/agent/engine.go` RunSkillGlobal / memory `doc_creation_freeform_agent_goal_only`）。其余 input 字段不进 prompt。**结论：上一版内容 + 新指令必须拼进 goal 字符串**，不能指望放别的字段生效。
2. 现有闭环：`useDocCreationChat.send(goal, selection?)` → `api.docCreation.createPlan` → `generatePlan` → proposal。不改后端。
3. 现有硬化必须**全部保留**：`inflight` 网络级互斥、`mounted`/`docIdRef` stale 守卫、proposal.status 状态机、apply 409→conflicted、`hasPendingReview`。
4. replace_range（选区精修）路径**本期不纳入**细修；选区编辑保持一次性。细修只针对 `rewrite_document`（整文）提案。

## 设计（方向，codex 按此实现）

1. **细修语义**：当对话里存在一个 `ready` 的待评审 proposal（且非 replace_range），用户再发一条指令时＝**对该提案细修**：
   - 组装 goal：把**上一版 proposal 的 preview_markdown** + 新指令拼进 goal，类似：
     `这是上一版生成的完整文档：\n<上一版 preview_markdown>\n\n请在此基础上按以下要求调整，并仍输出完整文档：<新指令>`
   - **取代旧提案**：先对旧 pending proposal 调 `rejectProposal`（保持单 active、状态机干净），再 `createPlan({goal: 细修goal, operation_intent:'rewrite_document', target_document_id})` → `generatePlan` → 新 proposal 成为当前待评审。
2. **放开单 active 拦截以支持细修**：当前 `hasPendingReview` 时 composer 被硬禁。改为：**有 pending proposal 时仍可发送，发送即"基于上一版细修"**（composer 不再硬禁，提示文案改为"发送将基于上一版继续调整"）。无 pending 时＝普通新建生成（现状不变）。
3. **上下文来源**：最近一条 assistant 消息的 `proposal.preview_markdown`。
4. **取代的 UI**：被取代的旧 assistant 卡标记为"已被新版本取代"（或置为 rejected 态），新卡为当前 ready。

## 不做（避免 scope 膨胀）

- 不引入后端 conversation/session；不动 createPlan/generate 契约。
- 不做 replace_range 的细修。
- 不做无限历史拼接（只带"上一版" 1 份，避免 goal 爆炸；可加长度上限，超长截断上一版 preview）。

## 验收（Claude 把关 + 真后端验证）

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 细修基于上一版 | 生成草稿后发"再短一点"→ 新提案明显是上一版的精简，而非另起炉灶 |
| AC-2 | 取代单 active | 旧 pending 被 reject、新 proposal 成为唯一待评审；diff 显示新版 |
| AC-3 | 硬化保留 | inflight/mounted/stale/conflict/document_id 校验均在；连点不并发 |
| AC-4 | 不污染选区编辑 | replace_range（有选区）仍一次性、不走细修 |
| AC-5 | 质量 | tsc 0；真后端 e2e（草稿→再短一点→内容确为精简版）|

## codex 实施边界

- **只改前端**：主要 `web/app/src/components/doc-workbench/useDocCreationChat.ts`、`DocAiRail.tsx`、必要时 `DocWorkbenchShell.tsx`（composer 禁用逻辑）。**不改后端、不改 api.ts 契约**。
- **禁止**：跑 docker/compose/部署/任何 live stack 操作；改后端 Go；动 replace_range 逻辑。
- 自检 tsc（若环境无 node_modules 则跳过，由 Claude 复验）。产出后由 Claude 审 diff、真后端验证、部署。
