---
status: accepted
---

# Doc Workbench 改造为「Obsidian × Cursor」模型

> 2026-07-08 语义冻结：本文记录历史 Doc Workbench 设计与编辑器内核决策；当前产品入口 canonical 为 `/studio`，`/workbench` 只作为 legacy alias / 历史代码命名。新增后端命名不得继续把 Workbench 当正式领域名，见 ADR 0032。

## 决策

`/workbench/doc` 当前是一座超载驾驶舱：2800 行单文件、固定三栏塞 10+ 面板、主闭环（目标→Plan→Proposal→评审→应用）被 DLP / web 搜索 / 预设淹没、用 Monaco 当 markdown 源码编辑器（"像代码编辑器"）。我们决定按「对 Obsidian 做一次 Cursor 式改造」的统一心智重构它：

1. **编辑器（D）**：Monaco → **CodeMirror 6**，提供 Obsidian 式视图模式切换——**Live Preview**（边打边渲染、语法随光标揭开）/ **Source**（裸 markdown）/ **Reading**（只读渲染），三档同内核切装饰；**markdown 始终是内容真源**。
2. **信息架构（A，IA-1）**：从"3 栏 10 面板"坍缩为"**文档主区 + 单条 AI 副栏 + 按需抽屉**"。文档是绝对主角；AI 副栏默认只露主闭环；trace / revisions / collaborators / 评论 / DLP / web 搜索全部降级为渐进式抽屉/弹层。
3. **人机交互（B，Cursor 式）**：AI 副栏由表单改为**对话流**；AI 产出的 **Proposal 以文档内行内 diff 逐块 Accept/Reject** 呈现。有 Proposal 在途时主栏自动进入**第四档「Diff 评审」视图**（源码态红绿增删），接受后回到 Live Preview，落为新 Revision。
4. **Plate 孤岛弃用**：`@udecode/plate` 全家桶与 `PlateEditor.tsx` 已安装但从未接线，`documents.content`（JSONB）一直为空——本次明确**不启用 Plate、不做块状 WYSIWYG**，`content` 列暂保留不写入。

## 为什么

- markdown 保持真源 → **agent 的 markdown proposal 链路（preview_markdown / patch_json / Revision 快照）零转换、原样可用**；若改 Plate JSON 则需引入 markdown↔Plate 双向序列化与冲突处理。
- Live Preview 直接根治"像代码编辑器"的痛点 D，又不付 WYSIWYG 块模型的工程代价；CM6 正是 Obsidian 的内核，路径成熟。
- "文档主角 + 单 AI 副栏 + 渐进式"一次性解决痛点 A（过载）与 B（主闭环被埋），二者本是同一病根：无主次。

## 考虑过的替代方案

- **启用 Plate 做 Notion 式块状 WYSIWYG**（曾的 D1）：被否。手感虽好，但要把 markdown-centric 的 agent 链路改造成块模型 + 引入序列化转换 + 行内 diff 在块模型里更难；收益不抵风险。
- **仅把 Monaco 换成更柔的 markdown 编辑器**（曾的 D2）：被否。治标不治本，仍是源码写作手感，达不到 Obsidian Live Preview 的"边打边渲染"。
- **侧栏整段 markdown diff 套用**（现状评审方式）：被否。与"像 Cursor"的要求不符，改为文档内行内逐块评审。

## 修订（S-5，2026-05-31，经 codex 决策讨论）

原文写的 proposal 评审是「Cursor 行内 diff **逐块** Accept/Reject」。S-5 实施前查清后端事实并与 codex 讨论后**收窄**该决策：

- 后端 `applyProposal` 对 `patch_json.markdown_patch.operations` **整体原子应用**（写 `change_kind='agent_suggestion'` 的 revision），**无 per-operation / per-hunk / 部分应用端点**。
- 纯前端 per-hunk（diff→勾选→合并→`updateDraft`）会**绕过 applyProposal、丢 agent_suggestion 溯源、与 proposal 状态机/冲突保护分叉**——codex 明确反对作为正式路径。
- **S-5 采用方案 B**：DocCanvas 第四档「Diff 评审」用 `@codemirror/merge` 做**文档内行内 diff 可视化（只读）**（当前 vs 提案），配**单个整体「采纳」(applyProposal) / 「拒绝」(rejectProposal)**。拿到"改动在文档里看"的核心体验，且守住后端契约与溯源。
- **「逐块 / 逐 operation 采纳」登记为 follow-up**：需后端先支持 operation-level partial apply（给 operation 加稳定 id + `applyProposal(operation_ids)`，仍写 agent_suggestion revision、保 base_revision 冲突保护）——属 P 级后端契约变更，独立立项。

## 后果

- **需在 prototype 阶段先打 CM6 Live Preview spike**：核实 CM6 + markdown 装饰能否复刻 Obsidian 的"语法随光标揭开"。（已于 S-1 验证通过。）
- **行内 diff 评审**：S-5 用 `@codemirror/merge` 统一视图渲染当前 vs 提案的行内红绿；整体采纳走 applyProposal，逐块采纳待后端 partial-apply（见上「修订」）。
- `documents.content` JSONB 列与 Plate 依赖成为**已知死代码**，可在后续清理任务中评估删除（本次不删，避免扩大范围）。
- `/workbench/doc` 与 `/doc-collections` 仍共用 `documents` 表；本次只改创作台，文档库界面的对齐留作后续。
- AI 副栏对话外壳**优先复用 `/workbench/draw` 的 chat 组件**（prototype 阶段确认可复用性）。
