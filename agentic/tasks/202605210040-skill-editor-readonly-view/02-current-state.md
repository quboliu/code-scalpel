# 现状分析

## 文档信息

- Task ID: 202605210040-skill-editor-readonly-view
- 日期: 2026-05-21

## 当前实现位置

| 文件 | 角色 |
| --- | --- |
| `web/app/src/components/skills/skill-detail-modal.tsx` | 技能详情弹窗 |
| `web/app/src/components/skills/skill-editor.tsx` | 三视图技能编辑器 `SkillEditor` |
| `web/app/src/app/(dashboard)/codesets/[id]/agent/decks/page.tsx` | 项目工作台，也用 `SkillEditor` |

## SkillDetailModal 现状

`SkillDetailModal` 有三个 `mode`：

- `view`：一段**手写的只读展示**——`Field` 子组件 + 标题区 + 元信息 grid +
  步骤列表 / 工具白名单 + 提示词 `<pre>`。字段较简略（无图标/颜色/模型等）。
- `edit`：渲染 `SkillEditor`（仅自定义技能进入）。
- `copy`：项目选择器（仅内置技能可达）。

技能进入路径：

- **内置技能**（`visibility==='system'`）：`view` 只读展示 → 可点「复制到项目
  并自定义」进入 `copy`。**永远进不了三视图编辑器**。
- **自定义技能**：`view` 只读展示 → 点「编辑」进入 `edit`（`SkillEditor`）。

## SkillEditor 现状

`SkillEditor`（上一任务产出）是三视图编辑器（表单 / JSON / SKILL.md），
**只有可编辑这一种形态**，没有只读模式：

- 表单控件（input / select / textarea / checkbox / 步骤增删按钮）均无 disabled
  控制。
- JSON / SKILL.md 的 Monaco 编辑器 `options` 未设 `readOnly`。
- 底部操作区固定为「取消 / 保存（创建/编辑）」。
- props：`skill / availableTools / onSave / onCancel`。

被 `SkillDetailModal`（自定义技能 edit 态）和 `decks/page.tsx`（编辑/新建）
共用。

## 已知问题

1. 内置技能看不到三视图编辑界面，只能看 `SkillDetailModal` 里字段较少的手写
   只读卡片——与「编辑界面的完整展示」不一致。
2. `SkillEditor` 无只读模式，无法直接复用于内置技能的展示。
3. `SkillDetailModal` 的手写只读展示与 `SkillEditor` 的字段展示是**两套**重复的
   展示逻辑，且手写那套字段不全。

## 可能受影响的上下游

- `SkillEditor` 新增只读分支后，需保证：
  - `SkillDetailModal` 自定义技能编辑态仍可编辑保存。
  - `decks/page.tsx` 编辑/新建技能仍正常。
- 废弃 `SkillDetailModal` 的 `view` 态手写展示后，其承载的「复制到项目」入口、
  弹窗关闭/防误关行为需在新结构中重新承接。

## 后端约束（无需改动）

- 后端 `UpdateSkill` 已拒绝 `visibility==='system'` 的更新——即使前端意外放开
  内置技能的编辑，后端仍是兜底防线。本任务只改前端展示层，不依赖也不改动该
  约束。
