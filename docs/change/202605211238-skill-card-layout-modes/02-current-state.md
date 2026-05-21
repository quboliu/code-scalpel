# 02 现状分析

## 文档信息

- Task ID: 202605211238-skill-card-layout-modes
- 需求标题: 技能卡片标题强化与排列方式切换
- 日期: 2026-05-21
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `web/app/src/app/(dashboard)/skills/page.tsx`
- 关键页面: `SkillsPage`
- 关键组件: 同文件内 `SkillCard`
- 封面机制: `web/app/src/lib/skill-covers.ts`
- 封面资源: `web/app/public/skill-covers/*.svg`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/skills/page.tsx` | `/skills` 页面、筛选、搜索、网格列表、技能卡片 | 是 |
| `web/app/src/lib/skill-covers.ts` | 技能封面选择与默认封面哈希 | 否 |
| `web/app/public/skill-covers/*.svg` | 已认可的 8 个封面 SVG | 否 |
| `docs/change/202605211238-skill-card-layout-modes/` | 本任务交付文档 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
用户进入 /skills
  -> SkillsPage 使用 React Query 调用 api.agent.listSkills()
  -> SkillsPage 使用 React Query 调用 api.projects.list({ page_size: 100 })
  -> 根据分类筛选与搜索关键字计算 filtered
  -> 固定 grid 渲染 SkillCard
  -> 用户点击 SkillCard 打开 SkillDetailModal
```

### 2.2 关键调用说明

- `api.agent.listSkills()` 提供技能名称、描述、分类、执行模式、可见性、project_id、steps、allowed_tools、output_format 等信息。
- `api.projects.list()` 提供项目 id 到项目名称的映射，用于展示 project 标记。
- `getSkillCover(skill)` 根据技能配置或默认哈希返回封面图片。
- `SkillDetailModal` 通过 `selectedSkill` 控制打开和关闭。

## 3. 当前实现机制

### 3.1 功能行为

- 页面顶部展示标题和说明。
- 分类筛选以圆角 chip 展示，搜索框在右侧。
- 加载态使用固定 3 列骨架屏。
- 空态使用 Card 展示。
- 非空态使用 `grid gap-5 sm:grid-cols-2 xl:grid-cols-3` 固定布局。
- `SkillCard` 仅支持纵向网格卡片，封面在上，内容在下。

### 3.2 关键逻辑

- 分类统计由 `allSkills` 计算。
- 搜索匹配 `name`、`description` 和 `slug`。
- 卡片内部解析 `steps` 与 `allowed_tools`，底部展示步骤数或工具数。
- `visibility === 'system'` 时在封面右上方展示“内置”标记。

### 3.3 已有保护/约束

- `steps` 和 `allowed_tools` JSON 解析失败时回退为空数组。
- 卡片支持 `Enter` 和空格键触发打开详情。
- 深色模式主要通过 Tailwind `dark:` 类处理。

## 4. 已知问题

- 技能名称位于内容区第一行，字号为 `text-[15px]`，不够突出。
- 封面占据卡片顶部大面积区域，视觉优先级高于名称。
- 无视图状态，也没有 localStorage 持久化。
- 布局固定为最多三列，不能满足不同信息密度需求。
- 列表视图不存在。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- `/skills` 页面筛选区需要增加视图切换控件。
- `SkillCard` 需要支持网格和列表两种视觉结构。
- 加载骨架屏需要根据视图模式和列数调整。

### 5.2 相关接口

- 无接口变更；继续使用现有技能与项目列表接口。

### 5.3 相关配置

- 无项目配置变更。

### 5.4 相关表结构 / 存储结构

- 无数据库表结构变更。
- 浏览器 localStorage 可新增一个技能页面视图偏好键。

## 6. 上下游影响

### 6.1 上游依赖

- 依赖技能列表接口字段语义稳定。
- 依赖封面路径可继续被 CSS `backgroundImage` 或图片背景使用。

### 6.2 下游影响

- 用户点击卡片打开详情的行为必须保持。
- 深色模式和响应式布局会直接影响 `/skills` 页面浏览体验。
- 本任务不影响技能创建、编辑、执行或详情弹窗内部逻辑。

## 7. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: 标题视觉层级不足；缺少 3 / 4 / 5 列网格与列表切换；缺少偏好持久化。
- 后续设计重点: 在不改封面资源的前提下，用卡片布局、蒙版和排版把标题提升为主视觉，同时补齐视图切换与持久化。
