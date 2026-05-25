# 方案设计

## 文档信息

- Task ID: 202605210040-skill-editor-readonly-view
- 日期: 2026-05-21
- 任务分级: A 级

## 候选方案对比

| 方案 | 说明 | 取舍 |
| --- | --- | --- |
| A 给 SkillEditor 加只读模式，内置技能复用它 | 一套组件，只读=禁用输入 | **选定**。展示逻辑单一、字段天然完整 |
| B 保留手写只读展示，再补字段 | 维护两套展示 | 否决。重复逻辑、易不一致 |
| C 手写展示加一个「查看完整配置」入口跳三视图 | 多一层跳转 | 否决。用户要的是「点开即编辑界面」 |

选定方案 A：`SkillEditor` 增加 `readOnly` 模式，`SkillDetailModal` 统一改为
走 `SkillEditor`，废弃手写只读展示。

## 最终方案

### 一、SkillEditor 增加只读模式

新增两个 props：

- `readOnly?: boolean`——只读模式开关。
- `footerExtra?: React.ReactNode`——操作区注入的额外内容（用于内置技能放
  「复制到项目并自定义」按钮）。

`readOnly === true` 时：

- 表单视图所有控件 `disabled`：input / select / textarea / checkbox，
  以及步骤增删/移动按钮、「添加步骤」「添加章节」按钮。
- JSON / SKILL.md 的 Monaco `options.readOnly = true`。
- 三视图仍可自由切换（只读查看不同呈现）。
- 底部操作区不显示「保存」；显示 `footerExtra` + 「关闭」（调 `onCancel`）。
- 卡片标题显示「查看技能」。

`readOnly` 缺省为 `false`，可编辑场景（自定义技能、项目工作台）行为完全不变。

控件的 `disabled` 状态通过 `SkillForm` → `ToolWhitelistField` /
`OutputShapeField` 逐层透传。

### 二、SkillDetailModal 统一走 SkillEditor

废弃 `view` 态的手写只读展示（`Field` 组件及整段展示 JSX、`CATEGORY_LABELS` /
`TARGET_LABELS`）。`mode` 简化为 `main` / `copy`：

- `main`：渲染 `SkillEditor`
  - 内置技能：`<SkillEditor readOnly footerExtra={复制按钮}>`
  - 自定义技能：`<SkillEditor>`（可编辑）
- `copy`：项目选择器（保持不变）。

弹窗关闭/防误关：`DialogContent` 统一 `showCloseButton={false}`（`SkillEditor`
自带头部关闭按钮）。`onOpenChange` 仅在「`main` 态且内置技能（只读）」时允许
遮罩 / Esc 关闭——只读无未保存内容，可随意关；自定义技能编辑态与 `copy` 态
维持防误关，须经组件内按钮退出。

## 变更点清单

| # | 文件 | 变更 |
| --- | --- | --- |
| 1 | `web/app/src/components/skills/skill-editor.tsx` | 新增 `readOnly` / `footerExtra` props；表单控件按 `readOnly` 禁用；Monaco `readOnly`；操作区适配；标题适配 |
| 2 | `web/app/src/components/skills/skill-detail-modal.tsx` | 废弃手写只读展示；`mode` 简化为 `main`/`copy`；内置走只读 `SkillEditor`、自定义走可编辑 `SkillEditor` |

## 接口 / 数据结构 / 配置变更

- 无后端、无接口、无数据库、无配置变更。
- `SkillEditor` 新增的 props 均为可选，对既有调用方（`decks/page.tsx`）零影响。

## 兼容性影响

- `SkillEditor` 既有 props 不变，`readOnly` / `footerExtra` 缺省值使可编辑
  场景行为完全一致。
- `SkillDetailModal` 对外 props（`skill` / `projectName` / `onClose`）不变，
  `/skills` 页面调用零改动。

## 回滚方案

- 纯前端代码改动、无数据变更，`git revert` 本次提交即可完整回滚。

## 验证方案

- 前端：`tsc --noEmit`、Docker `next build`。
- 重建并部署 `frontend` 镜像（不涉及后端，server 不重建）。
- 无头冒烟：`/skills`、`/codesets/[id]/agent/decks` 返回 200。
- 客户端目测（需用户）：内置技能点开进只读三视图、字段完整展示且不可编辑、
  「复制到项目」可用；自定义技能仍可编辑保存；项目工作台编辑/新建正常。
