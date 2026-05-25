# 交付总结与闭环

## 文档信息

- Task ID: 202605210040-skill-editor-readonly-view
- 日期: 2026-05-21
- 任务分级: A 级

## 一、变更说明

### 改了什么

让**内置（只读）技能**点开后也进入完整的三视图编辑界面（表单 / JSON /
SKILL.md），所有字段与内容照常展示，只是全部不可编辑。

1. **SkillEditor 增加只读模式**：新增 `readOnly` 与 `footerExtra` 两个可选
   props。`readOnly` 时表单所有控件禁用、Monaco 编辑器只读、操作区改为
   「`footerExtra` + 关闭」、标题显示「查看技能」。
2. **SkillDetailModal 统一走 SkillEditor**：废弃原本一段手写的、字段较简略的
   只读卡片展示，`mode` 简化为 `main` / `copy`。内置技能渲染只读 `SkillEditor`
   并通过 `footerExtra` 注入「复制到项目并自定义」按钮；自定义技能渲染可编辑
   `SkillEditor`。

### 为什么这么改

- 此前内置技能点开只能看到 `SkillDetailModal` 里字段不全的手写只读卡片，看不到
  三视图编辑界面——与「编辑界面的完整展示」不一致。
- 复用 `SkillEditor` 做只读展示，使可编辑与只读共用同一套字段渲染逻辑，字段
  天然完整、不会出现两套展示不一致。

### 改动了哪些文件

| 文件 | 变更 |
| --- | --- |
| `web/app/src/components/skills/skill-editor.tsx` | 新增 `readOnly` / `footerExtra` props；表单控件按 `readOnly` 禁用；Monaco `readOnly`；操作区与标题适配 |
| `web/app/src/components/skills/skill-detail-modal.tsx` | 废弃手写只读展示；`mode` 简化为 `main`/`copy`；内置走只读 SkillEditor、自定义走可编辑 SkillEditor |

### 配置/接口/数据变更

- 无后端、无接口、无数据库、无配置变更。纯前端展示层调整。

### 回滚预案

- 纯前端代码改动、无数据变更，`git revert` 本次提交即可完整回滚。

### 已知限制

- 只读由前端控件禁用实现；后端 `UpdateSkill` 对 `visibility=system` 的拒绝
  仍是兜底防线，二者一致。
- 内置技能只读界面的 SKILL.md 视图同样仅对 freeform 技能开放（strategy 技能
  该 Tab 禁用），与可编辑模式一致。

## 二、闭环验收

### 需求是否完成

只读编辑界面已实现并通过构建检查；客户端交互待用户目测。

### 验收项逐条核对

| # | 验收标准 | 状态 | 证据 |
| --- | --- | --- | --- |
| 1 | 内置技能点开进入三视图界面 | ⏳ 待目测 | 代码已实现，内置技能渲染只读 SkillEditor |
| 2 | 内置技能界面全只读 | ⏳ 待目测 | 全控件 `disabled` + Monaco `readOnly` |
| 3 | 内置技能界面完整展示全部字段 | ⏳ 待目测 | 复用 SkillEditor 表单，字段与可编辑模式一致 |
| 4 | 内置技能保留「复制到项目并自定义」入口 | ⏳ 待目测 | 通过 `footerExtra` 注入复制按钮 |
| 5 | 自定义技能仍可编辑保存 | ⏳ 待目测 | `readOnly` 缺省 false，可编辑路径不变 |
| 6 | 项目工作台 decks 页面不受影响 | ⏳ 待目测 | 该处不传 `readOnly`；SSR 冒烟 200 |
| 7 | 前端 `tsc` / `next build` 通过 | ✅ | 见 04 文档第一节 |

### 验证证据

- 前端 `tsc`：本次改动文件全部无错。
- Docker `next build`：通过（exit 0）。
- 无头冒烟：`/skills`、`/codesets/[id]/agent/decks` 均 200。

详见 `04-verification.md`。

### 遗留问题

- **客户端目测未完成**：只读三视图的渲染、控件禁用态、复制入口等属客户端
  JS 渲染，无头环境无法验证，需用户在浏览器确认（`04-verification.md` 第五节
  6 项）。

### 上线建议 / 是否可发布

- 纯前端展示层调整，前端代码已部署、`next build` 通过；按 CLAUDE.md 调试纪律，
  客户端交互未取得症状级证据前，整体结论为「**代码已就绪并部署，等待用户
  浏览器目测确认**」。

### 后续待办

- 用户完成 `04-verification.md` 第五节 6 项浏览器目测；若有问题，按 CLAUDE.md
  调试纪律在浏览器 Console / Network 收证据后反馈。
