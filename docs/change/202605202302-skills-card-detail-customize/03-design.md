# 方案设计

## 文档信息

- Task ID: 202605202302-skills-card-detail-customize
- 日期: 2026-05-20
- 任务分级: P 级（数据库结构变更）

## 候选方案对比

### 议题一：技能详情的展示形式

| 方案 | 说明 | 取舍 |
| --- | --- | --- |
| A 弹窗 Modal | 点卡片在 `/skills` 页内弹出详情面板 | **选定**。轻量、不丢上下文、改动集中在一个页面 |
| B 独立详情页 | 跳转 `/skills/[slug]` 新路由 | 否决。需新建路由、改动面更大 |

用户决策：**弹窗 Modal**。

### 议题二：「把内置技能加入项目」的语义

| 方案 | 说明 | 取舍 |
| --- | --- | --- |
| A 复制成全局私有技能 | `CopySkill` 现成行为，不绑定项目 | 否决（不满足「绑定项目」诉求） |
| B 复制并绑定到具体代码集项目 | 副本带 `project_id` | **选定**。`skills` 表加 `project_id` 字段 |

用户决策：**绑定到具体代码集项目**。

### 议题三：绑定项目的副本可见范围

| 方案 | 说明 | 取舍 |
| --- | --- | --- |
| A 全局页 + 项目页都可见 | `project_id` 仅作归属标记 + 编辑入口判定 | **选定**。`/skills` 列表不按项目过滤，改动集中 |
| B 仅所属项目可见 | `/skills` 全局页过滤掉绑定副本 | 否决。两端都要加可见性过滤，复杂度高 |

用户决策：**全局页 + 项目页都可见**。

### 议题四：编辑入口位置

用户决策：**在 `/skills` 详情弹窗内直接编辑**（自定义技能）；内置技能弹窗为只读。

## 最终方案

### 数据模型

`skills` 表新增一个可空字段 `project_id`，标记「这份技能副本归属于哪个代码集项目」：

- 内置技能、历史全局私有技能：`project_id = NULL`。
- 通过「复制到项目」产生的副本：`project_id = 所选项目 ID`。

`project_id` 的语义价值：

1. 归属标记——`/skills` 卡片可显示「属于 XX 项目」。
2. 表达「该技能是为某项目定制的」，未来项目工作台可据此高亮/优先推荐。
3. 不改变可见性（议题三方案 A），不改变现有运行逻辑。

不加硬外键约束（仅加索引），原因见「风险评估」。

### 后端变更

1. **`internal/models/skill.go`**：`Skill` struct 新增
   ```go
   ProjectID *uuid.UUID `gorm:"type:uuid;index" json:"project_id,omitempty"`
   ```
   仅加字段 + 索引，**不声明 `Project` 关联对象**，避免 GORM AutoMigrate 生成
   硬外键约束。

2. **`pkg/agent/session.go` — `CopySkill`**：签名增加 `projectID *uuid.UUID`
   参数，复制时写入 `copy.ProjectID = projectID`。

3. **`pkg/agent/engine.go` — `CopySkill`**：转发新增参数。

4. **`pkg/api/agent/handler.go`**：
   - `copySkillRequest` 增加 `ProjectID *string` 字段。
   - `CopySkillHandler` 解析 `project_id`：非空时 `uuid.Parse`，校验对应 project
     存在（存在性校验，轻量；不存在返回 400），再传入 `engine.CopySkill`。

5. `UpdateSkill` / `DeleteSkill` / `ListSkills` **不改**——内置只读、副本可改的
   逻辑已由 `visibility` 保证；`ListSkills` 仍返回全部 active 技能（议题三方案 A）。

### 前端变更

1. **`web/app/src/lib/api.ts`**：
   - `Skill` interface 增加 `project_id?: string`。
   - `copySkill` 的 data 参数类型增加可选 `project_id?: string`。

2. **抽取共享技能编辑器** `web/app/src/components/skills/skill-editor.tsx`：
   把 `decks/page.tsx` 内的 `DeckEditor` 逻辑抽出为独立组件 `SkillEditor`，
   `decks` 页面改为引用该组件（行为零变化），`/skills` 详情弹窗复用同一组件。

3. **新增技能详情弹窗** `web/app/src/components/skills/skill-detail-modal.tsx`：
   - 只读视图：展示完整字段（名称、描述、分类、执行模式、目标类型、输出格式、
     步骤列表 / 工具白名单、提示词、模型、可见性、项目归属）。
   - 内置技能（`visibility === 'system'`）：仅只读视图 + 「复制到项目并自定义」按钮。
   - 自定义技能（`visibility !== 'system'`）：只读视图 + 「编辑」按钮，点击切到
     `SkillEditor` 内联编辑态，保存调用 `updateSkill`。
   - 「复制到项目」：弹出项目选择器（`api.projects.list` 拉取用户项目）+ 新名称
     输入，确认后调用 `copySkill(id, { name, project_id })`。

4. **`web/app/src/app/(dashboard)/skills/page.tsx`**：
   - `SkillCard` 增加 `onClick` → 打开 `SkillDetailModal`。
   - `SkillsPage` 持有「当前选中技能」状态、额外拉取 `api.projects.list()` 以建立
     `项目 ID → 项目名` 映射，`SkillCard` 据此显示项目归属标签。
   - 弹窗保存/复制成功后 `invalidateQueries(['skills'])` 刷新列表。

### 变更点清单

| # | 文件 | 变更 |
| --- | --- | --- |
| 1 | `internal/models/skill.go` | 新增 `ProjectID *uuid.UUID` 字段 |
| 2 | `pkg/agent/session.go` | `CopySkill` 增加 `projectID` 参数并写入副本 |
| 3 | `pkg/agent/engine.go` | `CopySkill` 转发 `projectID` |
| 4 | `pkg/api/agent/handler.go` | `copySkillRequest` + `CopySkillHandler` 解析校验 `project_id` |
| 5 | `web/app/src/lib/api.ts` | `Skill` 加 `project_id`；`copySkill` 参数加 `project_id` |
| 6 | `web/app/src/components/skills/skill-editor.tsx` | 新增（抽取自 `DeckEditor`） |
| 7 | `web/app/src/components/skills/skill-detail-modal.tsx` | 新增详情弹窗 |
| 8 | `web/app/src/app/(dashboard)/skills/page.tsx` | 卡片点击 + 弹窗接入 + 项目标签 |
| 9 | `web/app/src/app/(dashboard)/codesets/[id]/agent/decks/page.tsx` | 改为引用共享 `SkillEditor` |

## 接口 / 数据结构 / 配置变更

- 数据库：`skills` 表新增列 `project_id uuid`（可空，带索引，无外键约束）。
- HTTP 接口：`POST /agent/skills/:id/copy` 请求体新增可选字段 `project_id`
  （字符串 UUID）；不传时行为与现状完全一致。属公共接口的**向后兼容扩展**。
- 无配置文件变更、无部署脚本变更。

## 兼容性影响

- 存量 `skills` 行：迁移后 `project_id` 全部为 NULL，等价于现状全局技能。
- `copySkill` 不传 `project_id` 的旧调用（`decks` 页面 `handleCopy`）行为不变。
- `Skill` interface 新增字段为可选，不破坏既有前端代码。
- 抽取 `SkillEditor` 为纯重构，`decks` 页面对外行为不变。

## 回滚方案

1. **代码回滚**：`git revert` 本次提交即可。
2. **数据库回滚**：`project_id` 为可空新增列，无数据依赖。如需彻底移除：
   ```sql
   ALTER TABLE skills DROP COLUMN IF EXISTS project_id;
   ```
   该操作安全——存量副本数据仅丢失「项目归属」这一非关键标记，技能本体不受影响。
3. 因未加硬外键约束，回滚不涉及约束清理。

## 验证方案

- 后端：`go build ./...`、`go vet ./...`。
- 前端：Docker `node:18-alpine` 内 `npm ci` + `next build`。
- 重建并部署 `server` / `frontend` 镜像。
- 冒烟（无头可验项）：
  - `/skills` 返回 200。
  - `GET /agent/skills` 返回的技能对象含 `project_id` 字段。
  - `POST /agent/skills/:id/copy` 带 `project_id` 返回的副本 `project_id` 正确。
  - `PUT /agent/skills/:id` 对 system 技能返回错误、对私有副本成功。
- 客户端目测（需用户）：卡片点开弹窗、内置只读、自定义可编辑、复制到项目流程。

## 高风险改动附加要求（P 级）

### 风险评估

| 风险 | 等级 | 缓解措施 |
| --- | --- | --- |
| 新增列影响存量查询 | 低 | 列可空、无默认值约束、无外键；GORM AutoMigrate 自动建列 |
| 外键约束导致删项目报错 | 低 | **不加硬外键约束**，仅加索引；项目软删除时副本 `project_id` 成为悬空标记，可接受 |
| `CopySkill` 公共接口签名变更遗漏调用方 | 中 | 三层调用方（session/engine/handler）+ 前端集中改；`go build` 全量编译兜底 |
| 抽取 `SkillEditor` 破坏 `decks` 页面 | 中 | 纯重构、保持组件 props 与行为；构建 + `decks` 页面冒烟验证 |
| `UpdateSkill` 不校验 `owner_id` 的遗留风险 | 低（既有） | 本次不扩大范围，仅在文档记录；本需求「内置只读」由 `visibility` 保证 |

### 灰度 / 分批发布建议

- 数据库变更为「加可空列」，对存量零影响，无需分批，可随服务一次性发布。
- 前端为新增交互，不影响既有页面路径，无需灰度开关。
- 发布顺序：先发后端（含 AutoMigrate 建列），再发前端，避免前端引用尚不存在的
  `project_id` 字段（实际 `project_id` 为可选字段，顺序颠倒也不会报错，仅作稳妥建议）。

### 监控观察点

- 服务启动日志：确认 GORM AutoMigrate 对 `skills` 表执行了 `ADD COLUMN project_id`。
- `POST /agent/skills/:id/copy` 的成功率与响应；返回体 `project_id` 是否符合预期。
- `PUT /agent/skills/:id` 错误率：内置技能编辑应稳定返回业务错误而非 5xx。
- `/skills` 页面加载与 `GET /agent/skills`、`GET /projects` 的响应状态。
