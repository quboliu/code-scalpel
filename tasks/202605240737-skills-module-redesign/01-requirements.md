# 01 - 需求分析（skills 模块 UI 重新设计）

- Task ID：202605240737-skills-module-redesign
- 日期：2026-05-24
- 任务级别：A 级（中等规模 UI 重构，前端为主，不含 DB schema 变更）
- 提出人：quboliu
- 入口：`http://192.168.67.3:3000/skills`

## 需求背景

`/skills` 是「SKILL 集」的全局入口（task 202605200632 已统一各模块技能定义到此页）。当前页面虽功能完整，但卡片视觉粗糙、信息层次混乱，与刚做完 PR1+PR2 重设计的 `/doc-collections` 形成明显反差。用户原话：

> 这个模块的 UI 也再优化一下，每个 SKILL 的卡片也比较丑，参照世界上的优秀设计进行重构，先给出方案，然后开始落地实现。可以和 codex 通力合作。

伴随约束（来自项目记忆与上下文）：

- agy 仅做 review / 提意见，不参与改代码
- codex 可参与独立设计 + 实施
- 先方案后实施，方案要让用户先点头

## 目标

1. **视觉系统统一**：与 `/doc-collections` 共用一套设计语言（HSL hash 配色、coverGradient、firstEmoji 视觉锚点、sticky toolbar、DropdownMenu）。
2. **卡片信息层次重排**：让用户一眼看到「这是干嘛的」「能否直接调」「我的还是内置」。
3. **保持已有功能不退化**：现有过滤、搜索、Grid/List 切换、3/4/5 列选择、详情弹窗、复制到项目都要保留。
4. **复用已有基建**：能复用 doc-collections 的 `tag-color.ts`（tagColor / coverGradient / firstEmoji）就别再造。

## 非目标

- 不动后端 schema 与 API 契约
- 不引入新的全局过滤模型（保持当前的 category + 搜索；如果设计需要多标签 OR，前端聚合即可，不动 API）
- 不重写 SkillDetailModal 内部的 SkillEditor 三视图（编辑器本身是上一个任务的产物，本次只重设计列表卡片与列表页骨架）
- 不引入新的拖拽、批量操作、收藏、置顶等新功能（与本任务 scope 无关；如需可单开任务）

## 输入

- 现有页面：`web/app/src/app/(dashboard)/skills/page.tsx`（498 行，含 SkillCard）
- 现有详情弹窗：`web/app/src/components/skills/skill-detail-modal.tsx`
- 现有 cover：`web/app/src/lib/skill-covers.ts`（8 张 SVG 通过 slug hash 分配）
- 设计基建：`web/app/src/lib/tag-color.ts`（tagColor / coverGradient / firstEmoji / extractFirstParagraph）
- 范例：`/doc-collections` 页面（commit 8f946a2 + 612fda3 后的最终态）

## 输出

- `02-current-state.md`：摸底报告
- `03-design.md`：合并 claude / codex / agy 意见后的最终设计
- `04-verification.md`：验证记录
- `05-delivery.md`：交付闭环
- `commands.md`：命令记录
- 代码改动：以 `web/app/src/app/(dashboard)/skills/page.tsx` 为主，按需新增组件

## 影响范围

| 层级 | 影响 |
|---|---|
| DB | 无 |
| 后端 API | 无 |
| 前端路由 | 无（仍是 `/skills`） |
| 前端组件 | SkillsPage、SkillCard（可能拆出去）、可能新增 SkillFilterBar 等 |
| 用户行为 | 列表过滤 / Grid-List 切换 / 详情弹窗均保留 |
| i18n | 保留现有 key；如新增交互需补 t() |

## 约束条件

- 不能破坏现有 localStorage 持久化（`skills.layoutPreference.v2`），新设计如需新增 key 要做平滑迁移
- 不能破坏现有 SkillDetailModal 入口（卡片点击 → setSelectedSkill）
- 与 doc-collections 视觉风格统一是硬约束，不是软建议
- 必须支持 dark mode（doc-collections 已支持，skills 不能落后）
- 不引入新依赖（沿用 lucide-react / shadcn / tailwind）

## 风险点

| 风险 | 等级 | 缓解 |
|---|---|---|
| 重写卡片导致已有交互回归 | 中 | 详情弹窗 / 复制 / 过滤逐项验证 |
| 视觉风格主观，多轮拉扯 | 中 | 用 codex + agy 三方设计，用户最后拍板 |
| `skill-covers.ts` 8 张静态 SVG 与 coverGradient 共存可能混乱 | 中 | 设计阶段决断「保留 SVG / 全切 gradient / 二者叠加」之一 |
| Grid/List 切换、3/4/5 列下拉的现有控件 UX 太重 | 低 | 重设计可压缩，但不删除功能 |

## 验收标准（AC）

| # | 项 | 期望 |
|---|---|---|
| AC1 | 视觉风格 | 与 `/doc-collections` 同源（同一种 hash 配色、同一种 cover 风格、同一种 toolbar 排版） |
| AC2 | SkillCard 信息层次 | 从上到下：视觉锚点（emoji/cover） → 标题 → 分类与类型 → 描述 → 元数据（步骤/工具/输出 + 项目 + 内置标记） |
| AC3 | 顶部 toolbar | 搜索 + 分类过滤 + Grid/List 切换 + 3/4/5 列下拉，全部保留；视觉与 doc-collections 同构 |
| AC4 | sticky 行为 | 顶部 toolbar 滚动时保持可达（参考 doc-collections sticky header） |
| AC5 | 内置 vs 自定义 | 视觉区分明显（不是单个小角标） |
| AC6 | 点击卡片 | 仍打开 SkillDetailModal，不破坏现有详情弹窗 |
| AC7 | localStorage 持久 | layoutMode + gridColumns 仍持久；旧 v2 key 平滑迁移或保留 |
| AC8 | dark mode | 完整支持；卡片 / toolbar / 过滤 chip 暗色下都可读 |
| AC9 | tsc + vitest | 全过 |
| AC10 | docker rebuild | server + frontend 起得来，`/skills` 200 |
| AC11 | 用户浏览器实测 | 用户在 192.168.67.3:3000/skills 看到「显著比之前好看」（症状级验收） |
