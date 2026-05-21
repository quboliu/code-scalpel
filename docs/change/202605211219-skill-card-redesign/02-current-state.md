# 02 现状分析

## 文档信息

- Task ID: 202605211219-skill-card-redesign
- 需求标题: 重新设计 `/skills` 技能卡片封面与卡片 UI
- 日期: 2026-05-21
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `web/app/src/app/(dashboard)/skills/page.tsx`
- 封面清单与分配: `web/app/src/lib/skill-covers.ts`
- 静态封面资源: `web/app/public/skill-covers/*.svg`
- 相关详情弹窗: `web/app/src/components/skills/skill-detail-modal.tsx`，本任务不修改。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/skills/page.tsx` | `/skills` 页面和 `SkillCard` 组件 | 是，只调整 `SkillCard` 视觉类名 |
| `web/app/src/lib/skill-covers.ts` | 定义 8 个封面 ID、路径、默认哈希和自定义封面读取 | 否，必须保持机制不变 |
| `web/app/public/skill-covers/*.svg` | 8 个技能封面静态资源 | 是，重画 SVG 内容 |
| `docs/change/202605211219-skill-card-redesign/` | 本任务交付文档 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
用户进入 /skills
  -> SkillsPage 使用 useQuery 调用 api.agent.listSkills()
  -> filtered 根据搜索和类别筛选技能
  -> SkillCard 接收 skill、projectName、onClick
  -> SkillCard 调用 getSkillCover(skill)
  -> getSkillCover 读取 config.cover 或默认哈希，返回 /skill-covers/<id>.svg
  -> 卡片 header 使用 backgroundImage 展示 SVG
```

### 2.2 关键调用说明

- `getSkillCover(skill)` 是封面机制的唯一入口，优先使用 `config.cover`，否则用 `category:slug/id` 做确定性哈希分配。
- `SkillCard` 解析 `skill.steps` 和 `skill.allowed_tools` 计算底部 meta 文案。
- system 技能通过 `skill.visibility === 'system'` 展示“内置”标记。

## 3. 当前实现机制

### 3.1 功能行为

- `/skills` 页面支持按类别筛选、按关键词搜索、点击卡片打开详情弹窗。
- 卡片封面目前作为 header 背景图展示，高度固定为 `78px`。
- header 上叠加深色渐变蒙层，用来保证浅色文字和徽章可读。

### 3.2 关键逻辑

- `CATEGORY_LABELS` 提供类别中文文案和徽章色。
- `TARGET_LABELS` 提供目标类型中文文案。
- `SkillCard` 用 `line-clamp-2` 控制描述高度，底部 meta 行展示目标类型、步骤/工具数量、输出格式。

### 3.3 已有保护/约束

- 解析 JSON 字段时使用 `try/catch`，异常时回退为空数组。
- 卡片支持键盘 Enter/Space 触发点击。
- `getConfiguredSkillCoverId` 会校验自定义封面 ID 必须存在于 `SKILL_COVERS`。

## 4. 已知问题

- 8 个封面多数使用 `#0f172a`、`#111827`、`#020617` 等深色底，整体偏黑。
- 多个 SVG 存在强对比、发光感或厚重图形，和“简约、自然、明亮”的新方向不符。
- 卡片 header 只有 `78px`，封面像窄条，不利于展示视觉资产。
- 当前标题为 `text-sm font-semibold`，与描述、徽章层级差距不够明显。
- header 上的白色 outline 徽章依赖深色蒙层，新封面改浅色后需要重新梳理徽章样式。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- `/skills` 技能列表页面。
- 技能封面静态资源。

### 5.2 相关接口

- 不涉及接口修改。继续使用现有 `api.agent.listSkills()` 和 `api.projects.list()`。

### 5.3 相关配置

- 不涉及配置修改。`config.cover` 的读取逻辑保持不变。

### 5.4 相关表结构 / 存储结构

- 不涉及数据库或存储结构修改。

## 6. 上下游影响

### 6.1 上游依赖

- 技能数据结构需继续提供当前字段: `name`、`description`、`slug`、`category`、`execution_mode`、`visibility`、`target_type`、`steps`、`allowed_tools`、`output_format`、`project_id`。
- 静态资源服务需继续能访问 `/skill-covers/<id>.svg`。

### 6.2 下游影响

- 用户在 `/skills` 页面看到新的封面和卡片视觉。
- 技能详情弹窗、技能创建、封面配置和 system 技能只读逻辑不受影响。

## 7. 现状结论

- 当前方案是否满足需求: 不满足，新需求要求浅色简约封面和更精致卡片视觉。
- 主要缺口: SVG 视觉风格、封面比例、标题层级、徽章样式和 hover 细节。
- 后续设计重点: 在不改变机制和数据流的前提下，只改静态资源和 `SkillCard` 表现层。
