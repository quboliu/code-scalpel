# 交付总结与闭环

## 文档信息

- Task ID: 202605202302-skills-card-detail-customize
- 日期: 2026-05-20
- 任务分级: P 级（数据库结构变更）

## 一、变更说明

### 改了什么

让 `/skills` 页面的技能卡片可点开查看完整内容，并支持「内置只读、自定义可改、
把内置技能复制到代码集项目后可改」。

1. **数据模型**：`skills` 表新增可空字段 `project_id`，标记技能副本归属的代码集项目。
2. **后端**：`CopySkill`（session/engine/handler 三层）增加 `project_id` 参数，
   复制时写入副本并校验目标项目存在。
3. **前端**：`/skills` 卡片可点击 → 弹出 `SkillDetailModal` 详情弹窗；内置技能
   只读 + 「复制到项目并自定义」，自定义技能可内联编辑；卡片显示项目归属标签。
4. **重构**：把项目工作台页面内联的 `DeckEditor` 抽取为共享组件 `SkillEditor`，
   `/skills` 弹窗与 `decks` 页面复用同一编辑器。

### 为什么这么改

- `/skills` 卡片此前完全没有点击交互（`SkillCard` 无 `onClick`），用户无法查看
  技能细节，是「点不开」的直接根因。
- 「内置只读、副本可改」的后端逻辑（`visibility=system` 拒绝 `UpdateSkill`、
  `CopySkill` 产出私有副本）此前已存在，但只被项目工作台页面使用；本次将其暴露
  到全局 `/skills` 页面。
- 用户要求复制出的副本「绑定到具体代码集项目」，故新增 `project_id` 字段。
- 抽取 `SkillEditor` 避免在弹窗里重复实现一套编辑器。

### 改动了哪些文件

| 文件 | 变更 |
| --- | --- |
| `internal/models/skill.go` | `Skill` 新增 `ProjectID *uuid.UUID` 字段 |
| `pkg/agent/session.go` | `CopySkill` 增加 `projectID` 参数、project 存在性校验 |
| `pkg/agent/engine.go` | `CopySkill` 转发 `projectID` |
| `pkg/api/agent/handler.go` | `copySkillRequest` + `CopySkillHandler` 解析 `project_id` |
| `web/app/src/lib/api.ts` | `Skill` 加 `project_id`；`copySkill` 参数加 `project_id` |
| `web/app/src/components/skills/skill-editor.tsx` | 新增（抽取自 `DeckEditor`） |
| `web/app/src/components/skills/skill-detail-modal.tsx` | 新增技能详情弹窗 |
| `web/app/src/app/(dashboard)/skills/page.tsx` | 卡片点击 + 弹窗 + 项目归属标签 |
| `web/app/src/app/(dashboard)/codesets/[id]/agent/decks/page.tsx` | 改用共享 `SkillEditor` |

### 配置/接口/数据变更

- **数据变更**：`skills` 表新增列 `project_id uuid`（可空、带索引、无外键约束）。
- **接口变更**：`POST /agent/skills/:id/copy` 请求体新增可选字段 `project_id`，
  属公共接口的向后兼容扩展（不传时行为与现状一致）。
- 无配置文件、无部署脚本变更。

### 回滚预案

1. 代码：`git revert` 本次提交。
2. 数据库（如需彻底移除新列）：`ALTER TABLE skills DROP COLUMN IF EXISTS project_id;`
   ——该列可空、无外键、无数据依赖，回滚安全。

### 已知限制

- `project_id` 不加硬外键约束：若所属项目被软删除，副本的 `project_id` 成为悬空
  标记（技能本体不受影响），与「项目软删除」既有语义一致，属可接受取舍。
- `UpdateSkill` 沿用既有行为，仅校验 `visibility != system`、不校验 `owner_id`
  ——这是改动前即存在的行为，本次未扩大范围去修复（见 02/03 文档「遗留风险」）。
- 客户端 JS 渲染目测未在无头环境完成，见下「遗留问题」。

## 二、闭环验收

### 需求是否完成

核心需求已实现并通过后端验证；客户端交互待用户目测确认。

### 验收项逐条核对

| # | 验收标准 | 状态 | 证据 |
| --- | --- | --- | --- |
| 1 | 卡片可点开，弹窗展示完整内容 | ⏳ 待目测 | 代码已实现 `SkillCard.onClick` + `SkillDetailModal`；`/skills` 200 |
| 2 | 内置技能弹窗只读、提供复制入口 | ⏳ 待目测 | 代码按 `visibility==='system'` 分支；后端 `PUT` 拒绝内置已 PASS |
| 3 | 自定义技能弹窗可编辑并保存 | ⏳ 待目测 | 代码复用 `SkillEditor`；后端 `PUT` 私有副本成功已 PASS |
| 4 | 复制内置技能到项目，副本带 project_id 且可改 | ✅ 后端已验证 | `verify_skills.py`：副本 `project_id`==目标项目、`visibility=private`、`PUT` 成功 |
| 5 | `go build`/`go vet`/`next build` 通过 | ✅ | 见 04 文档第一节 |
| 6 | 迁移后存量技能 project_id 为 NULL，既有查询不受影响 | ✅ | 16 条存量技能 `project_id` 全 NULL；列可空带索引 |

### 验证证据

- 后端构建 + `go vet`：通过。
- 前端 `tsc`：本次 5 个改动文件全部无错。
- Docker 三镜像构建：exit 0。
- 数据库迁移：`project_id` 列（uuid, nullable）+ `idx_skills_project_id` 索引已建。
- 后端接口级集成验证：`verify_skills.py` 全部 PASS（含内置只读、复制绑定项目、
  副本可改、非法项目拦截）。
- 无头冒烟：`/skills`、`/codesets/[id]/agent/decks`、`/health`、`/ready` 均 200。

详见 `04-verification.md`。

### 遗留问题

- **客户端目测未完成**：弹窗的点开、编辑、复制 UX 属客户端 JS 渲染，无头环境
  无法验证，需用户在浏览器确认（`04-verification.md` 第七节 5 项）。

### 上线建议 / 是否可发布

- 后端逻辑已通过接口级集成验证，**后端可发布**。
- 数据库变更为「加可空列」，对存量零影响，已随 server 部署自动完成迁移。
- 前端代码已部署，但按 CLAUDE.md 调试纪律——客户端交互未取得症状级证据前，
  整体结论为「**代码已就绪并部署，等待用户浏览器目测确认**」，目测通过后方可
  判定完全闭环。

### 后续待办

- 用户在 `http://192.168.67.3:3000/skills` 完成 `04-verification.md` 第七节
  5 项目测；若有问题，按 CLAUDE.md 调试纪律在浏览器 Console/Network 收证据后
  反馈，迭代续写本目录交付文档。
