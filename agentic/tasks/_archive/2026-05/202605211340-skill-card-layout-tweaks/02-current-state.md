# 02 现状分析

## 文档信息

- Task ID: 202605211340-skill-card-layout-tweaks
- 需求标题: 技能卡片排列控件与列表卡尺寸调整
- 日期: 2026-05-21
- 负责人: Codex

## 1. 当前功能实现位置

- 页面入口：`web/app/src/app/(dashboard)/skills/page.tsx`
- 主要组件：
  - `SkillsPage`：负责搜索、分类筛选、技能和项目数据查询、排列状态、列表渲染。
  - `SkillCard`：负责网格卡与列表卡的卡片结构。
- 依赖组件：
  - `SkillDetailModal`：点击技能后打开详情。
  - `Badge`、`Card`、`CardContent`：基础 UI。
  - `getSkillCover`：技能封面来源。

## 2. 关键代码路径

- `SkillLayoutMode = 'grid-3' | 'grid-4' | 'grid-5' | 'list'`：当前用单个状态同时表达排列类型和网格列数。
- `SKILL_LAYOUT_STORAGE_KEY = 'skills.layoutMode.v1'`：当前 localStorage 只保存单个 mode 字符串。
- `SKILL_LAYOUT_MODES`：当前把 `3 / 4 / 5 / 列表` 四个按钮平铺。
- `getSkillGridClass(layoutMode)`：
  - `grid-3`：`grid gap-5 sm:grid-cols-2 xl:grid-cols-3`
  - `grid-4`：`grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4`
  - `grid-5`：`grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5`
- 列表容器：`mx-auto flex max-w-5xl flex-col gap-4`
- 列表卡：`sm:min-h-[184px] sm:flex-row`，左侧信息区 `p-4 sm:p-5`，右侧封面 `sm:w-[280px]`、`min-h-[170px]`。

## 3. 数据流 / 调用链

1. `SkillsPage` 组件挂载后从 localStorage 读取排列偏好。
2. `useQuery(['skills'])` 调用 `api.agent.listSkills()` 获取技能列表。
3. `useQuery(['projects', 'for-skill-list'])` 调用 `api.projects.list({ page_size: 100 })` 获取项目名映射。
4. 用户通过分类按钮与搜索输入过滤 `allSkills`。
5. 当前 `layoutMode` 决定：
   - 容器使用网格 class 或列表 flex class。
   - `SkillCard` 收到 `layout='grid'` 或 `layout='list'`。
   - loading skeleton 使用对应形态。
6. 用户点击卡片时设置 `selectedSkill`，打开 `SkillDetailModal`。

## 4. 已知问题

| 问题 | 现象 | 原因 |
| --- | --- | --- |
| 5 列不生效 | 用户选择 5 后常看到 4 列 | 5 列绑定在 `2xl:grid-cols-5`，dashboard 内容区受侧栏挤压，常达不到 1536px 断点 |
| 控件入口过多 | 3 / 4 / 5 / 列表 四个按钮并排 | 网格列数被设计成三个主按钮，没有区分排列类型与列数配置 |
| 列表卡偏大 | 列表卡高度和宽度接近展示卡片，不像紧凑行卡 | 容器 `max-w-5xl`、卡片 `sm:min-h-[184px]`、封面 `sm:w-[280px]`、描述 `line-clamp-3` 共同放大尺寸 |
| 偏好表达耦合 | 进入列表会覆盖原网格列数 | 单一 `layoutMode` 无法同时保存当前排列类型和最后选择的网格列数 |

## 5. 相关模块、接口、配置、表结构

- 相关模块：`/skills` 页面与 `SkillCard` 本地组件。
- 相关接口：
  - `GET /api/v1/agent/skills`
  - `GET /api/v1/projects`
- 相关配置：无项目配置变更。
- 数据库 / 表结构：无。
- localStorage：当前使用 `skills.layoutMode.v1`。

## 6. 可能受影响的上下游

- 上游：
  - 技能列表 API 返回的 `Skill` 数据结构。
  - 项目列表 API 返回的 project id 与名称。
- 下游：
  - 技能详情弹窗打开逻辑。
  - 用户浏览 `/skills` 的视觉和交互体验。
  - 浏览器 localStorage 中已有排列偏好。

## 7. 现状结论

问题集中在 `/skills` 页面本地展示层，可通过拆分排列类型与网格列数、调整 Tailwind 响应式断点、压缩列表卡样式完成。无需修改后端、接口、数据库、封面资源或公共布局。

