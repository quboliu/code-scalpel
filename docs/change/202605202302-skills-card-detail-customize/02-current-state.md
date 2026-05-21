# 现状分析

## 文档信息

- Task ID: 202605202302-skills-card-detail-customize
- 日期: 2026-05-20

## 当前功能实现位置

### 前端

| 文件 | 角色 |
| --- | --- |
| `web/app/src/app/(dashboard)/skills/page.tsx` | 全局「SKILL 集」页面：`SkillsPage` + `SkillCard` |
| `web/app/src/app/(dashboard)/codesets/[id]/agent/decks/page.tsx` | 项目工作台技能管理：`DeckManagerPage` + `DeckCard` + `DeckEditor` |
| `web/app/src/lib/api.ts` | API client：`api.agent.*` 技能接口、`api.projects.list`、`Skill` interface |

### 后端

| 文件 | 角色 |
| --- | --- |
| `internal/models/skill.go` | `Skill` 模型（表 `skills`） |
| `internal/models/project.go` | `Project` 模型（表 `projects`，前端称「代码集 / codeset」） |
| `pkg/api/agent/handler.go` | 技能 HTTP handler 与路由注册 `RegisterRoutes` |
| `pkg/agent/session.go` | `SessionStore`：技能 CRUD 的数据库实现 |
| `pkg/agent/engine.go` | `Engine`：对 `SessionStore` 的转发封装 |

## 关键代码路径

### `/skills` 页面（点不开的根因）

`skills/page.tsx` 的 `SkillCard`（第 147-201 行）是一个纯展示 `<div>`：

- 渲染分类、执行模式、内置徽章、名称、描述、目标类型、步骤/工具数、输出格式。
- **没有任何 `onClick` 或导航**，只有 hover 视觉效果。

这是「卡片点不开」的直接根因——交互从未实现。

### 技能数据接口

- `SkillsPage` 通过 `api.agent.listSkills()` → `GET /agent/skills` 一次性拿到
  **完整** `Skill[]`（含 `steps` / `prompt` / `allowed_tools` 等全部字段）。
  也就是说「点开看详情」前端已有数据，无需再请求单条接口。
- `Skill` interface（`api.ts` 第 2031-2053 行）字段齐全，但**没有 `project_id`**。

### 已存在的编辑/复制能力（在另一个页面）

`decks/page.tsx` 已实现完整的技能管理：

- `DeckEditor`（第 226-397 行）：编辑 name / description / execution_mode /
  output_format / prompt / steps / allowed_tools，调用 `createSkill` / `updateSkill`。
- `handleEdit`（第 77-83 行）：`visibility === 'system'` 时 toast 报错、拒绝编辑。
- `handleCopy`（第 85-88 行）：调用 `api.agent.copySkill(id, { name })`，无项目维度。
- `handleDelete`：`system` 技能直接 return。

结论：**编辑器与权限拦截在前端已存在，但被关在项目工作台页面里**，`/skills`
全局页面没有任何复用。

### 后端技能 CRUD 与权限

`pkg/api/agent/handler.go` 路由（均挂 `authMiddleware`）：

```text
GET    /agent/skills          ListSkills
GET    /agent/skills/:slug    GetSkill
POST   /agent/skills          CreateSkillHandler   → visibility=private, owner_id=当前用户
PUT    /agent/skills/:id      UpdateSkillHandler
DELETE /agent/skills/:id      DeleteSkillHandler
POST   /agent/skills/:id/copy CopySkillHandler
```

权限校验落在 `pkg/agent/session.go` 的 `SessionStore`：

- `UpdateSkill`（第 231-241 行）：`visibility == system` → 返回错误
  `cannot edit system card deck; copy it first`，**否则任何字段均可改**。
- `DeleteSkill`（第 243-253 行）：`visibility == system` → 拒绝。
- `CopySkill`（第 255-285 行）：深拷贝源技能，副本固定为
  `Category=custom`、`Visibility=private`、`OwnerID=当前用户`、`Status=active`。

也就是说，需求「内置只读、副本可改」的后端逻辑**已经完整存在**——内置技能因
`visibility=system` 被 `UpdateSkill` 拒绝；`CopySkill` 产出的私有副本天然可改。

## 数据流 / 调用链

```text
[复制]  前端 copySkill(id,{name})
        → POST /agent/skills/:id/copy
        → CopySkillHandler → engine.CopySkill → SessionStore.CopySkill
        → INSERT skills(visibility=private, owner_id=当前用户, category=custom)

[编辑]  前端 updateSkill(id,data)
        → PUT /agent/skills/:id
        → UpdateSkillHandler → engine.UpdateSkill → SessionStore.UpdateSkill
        → visibility==system 拒绝；否则 UPDATE skills
```

## 与本次需求相关的模块 / 接口 / 表结构

- 表 `skills`（`internal/models/skill.go`）：现有字段含 `visibility`(system/public/private)、
  `owner_id`。**无 `project_id`**——技能当前是全局实体，与项目无直接绑定。
- 表 `projects`（`internal/models/project.go`）：主键 `id`，含 `owner_id`、`name`。
- 技能与项目的现有关联：仅通过运行时的 `AgentSession`（`agent_sessions.skill_id` +
  `agent_sessions.project_id`）间接关联，不是字段级归属。
- 「skill set」无独立数据表，是前端聚合概念。
- 前端 `api.projects.list()` → `GET /projects` 已存在，返回
  `{ projects: Project[]; total: number }`，可用于复制时的项目选择器。

## 已知问题

1. **核心缺口**：`SkillCard` 无点击交互，`/skills` 页面无详情弹窗、无编辑入口。
2. `Skill` 模型与前端 interface 均无 `project_id`，无法表达「技能绑定到某项目」。
3. `CopySkill` 三层（session/engine/handler）均无项目维度参数。
4. 编辑器 `DeckEditor` 与卡片 `DeckCard` 当前耦合在 `decks/page.tsx` 内部，未抽出
   为可复用组件。
5. **遗留风险（非本次范围）**：`UpdateSkill` 只校验 `visibility != system`，
   不校验 `owner_id`——理论上任一登录用户可改任意非 system 的私有技能。本次不修复
   该既有行为，仅在设计文档记录。

## 可能受影响的上下游

- `/codesets/[id]/agent/decks` 与 `/skills` 共用 `listSkills` / `copySkill` /
  `updateSkill`：本次将 `copySkill` 增加可选 `project_id` 参数（不传时行为不变），
  并可能抽取共享 `SkillEditor` 组件，须保证 `decks` 页面行为零变化。
- 后端 GORM AutoMigrate：新增 `project_id` 列将在服务启动时自动建列。
