# 05 - 交付总结与闭环

- Task ID：202605240820-skills-remove-cover
- 日期：2026-05-24
- 任务级别：A 级（跨 3 前端文件 + 1 lib 整删；零后端）
- 上游：`tasks/202605240737-skills-module-redesign`（用户实测后否决其 cover 设计）
- 结论：cover 已彻底删除；自动验证全过；浏览器症状级验证待用户实测。

## 一、变更说明

### 改了什么

| 文件 | 变化 |
|---|---|
| `web/app/src/app/(dashboard)/skills/page.tsx` | 删 cover 相关 import / useMemo / hero 块 / 40px 方块；卡片改纯文字密度型；systemBadge 浮 article 右上 |
| `web/app/src/app/(dashboard)/skills/_components/skill-visual.ts` | 瘦身：删 pickSkillAnchor / getCategoryLetter / SkillVisualAnchor / firstEmoji import；仅保留 CATEGORY_LABELS + getCategoryIcon |
| `web/app/src/components/skills/skill-editor.tsx` | 删「封面」Labeled 整段 + 相关 import / 局部变量 |
| `web/app/src/lib/skill-covers.ts` | 整文件删除 |

### 为什么这么改

用户原话：

> 把我红框部分的设计全部去掉，把 SKILL 的封面设计彻底去掉，不仅是预览卡片，点进去的功能点里面也把封面设置这个功能点去掉。

附用户截图（已存证 `_user-screenshot.png`）：上一版的 cover 区把 `skill.icon` 字段当 emoji 渲染，导致 cover 区显示 `Building2 / GitBranch / Shield` 等字面字符串（因为后端 `skill.icon` 存的是 lucide icon 名称字符串而非 emoji）。

用户的决断不是修这个 bug，而是**彻底放弃 cover 设计** —— 不仅预览卡片去 cover，编辑器里的封面设置入口也一并去掉。

### 改动文件总计

4 个：1 删、3 改。零后端改动；零依赖增减。

### 配置 / 接口 / 数据变更

| 项 | 说明 |
|---|---|
| 配置 | 无 |
| 接口 | 无 |
| 数据库 | 无 |
| 数据兼容 | `skill.config.cover` 字段在 DB 中保留；前端不读不写。`skill.icon` / `skill.color` 字段同理（编辑器仍提供 icon/color 输入框作为字段编辑，但前端不渲染） |

### 已知限制

| 限制 | 说明 |
|---|---|
| 物理 SVG 文件 `web/public/skill-covers/*.svg` 未删 | 避免 git 噪音；后续如确认全无引用可在独立清理任务删 |
| `skill.icon` 字段编辑器仍存在但前端不渲染 | 后端字段保留；编辑器输入框为「字段编辑器」性质，不是「封面设置」 |

## 二、闭环验收

| AC | 项 | 结果 |
|---|---|---|
| AC1 | 卡片顶部无 cover hero 渐变块 | ✅ 已删 |
| AC2 | list 模式无 40px 渐变方块 / icon / emoji 锚点 | ✅ 已删 |
| AC3 | SkillEditor 无「封面」Labeled 区段 | ✅ 已删 |
| AC4 | skill-covers.ts 文件删除 | ✅ |
| AC5 | 卡片仍显示：category TagPill + 标题 + 描述 + ✨内置标 + meta + 项目 chip | ✅ |
| AC6 | 卡片点击仍弹 SkillDetailModal | ✅ |
| AC7 | tsc / vitest / docker rebuild / `/skills` 200 全过 | ✅ |
| AC8 | 用户浏览器实测 | ⏳ |

### 验证证据

- `npx tsc --noEmit` 零本任务错误
- `npx vitest run` 14 文件 / 100 case 全过
- `docker compose up -d --build frontend` Started
- `curl /skills` 200

## 三、上线建议

✅ 可发布。零 DB / API 改动；单 commit 可独立 revert。

## 四、后续待办

| 优先级 | 项 |
|---|---|
| P3 | `web/public/skill-covers/*.svg` 物理 SVG 文件清理（独立任务） |
| P3 | SkillEditor 的 icon / color 输入框是否保留？目前无前端渲染消费方；可视后端是否仍消费决定 |
