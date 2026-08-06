# 01 - 需求分析（彻底删除 skills 模块的封面设计）

- Task ID：202605240820-skills-remove-cover
- 日期：2026-05-24
- 任务级别：A 级（跨 3 个前端文件，删除一整个功能维度）
- 上游：`tasks/202605240737-skills-module-redesign`（上一任务引入 coverGradient + lucide icon 锚点，用户实测后否决）
- 入口：`http://192.168.67.3:3000/skills`

## 需求背景

用户原话：

> 把我红框部分的设计全部去掉，把 SKILL 的封面设计彻底去掉，不仅是预览卡片，点进去的功能点里面也把封面设置这个功能点去掉。

附用户截图（已存证为 `_user-screenshot.png`）：红框圈出卡片顶部 cover 区域，且 cover 区显示成了大字符串 `Building2` / `youtDashboa` / `GitBranch` / `Shield` 等 —— 因为 skill 后端字段 `skill.icon` 存的是 lucide icon 名称（字符串），上一任务的 `pickSkillAnchor` 误把它当 emoji 字面渲染。

但用户的诉求不是修这个 bug，是**彻底放弃 cover 设计**：

- 预览卡片不要 cover hero 区
- list 模式不要 40px 渐变方块
- SkillEditor 里的「封面」功能点（Labeled label="封面" 整块）也要去掉

## 目标

1. 卡片不再有任何 cover 视觉元素（渐变 hero / 40px 方块 / icon 锚点 / emoji 锚点 / 字母 fallback 全部消失）
2. SkillEditor 的「封面」配置入口删除
3. 不再保留 cover 相关基建（`skill-covers.ts` 整文件删；`pickSkillAnchor` / 字母 fallback 清理）
4. 卡片改为「纯文字密度型」设计（参考 Linear / Vercel 极简风）

## 非目标

- 不动 doc-collections（doc-collections 仍保留 coverGradient hero，那是经过验证的设计）
- 不动 `tag-color.ts`（其他模块用）
- 不动 `/public/skill-covers/*.svg` 物理文件（先留着；用户后续要删可在另一次任务清理）
- 不动后端 schema（skill.icon / skill.color / skill.config.cover 字段仍存在；本任务只是前端不渲染）
- 不重新引入 8 张 SVG cover（旧设计也不要）

## 输入

- 现状：上一任务 commit `dec6c11` 后的 page.tsx（带 coverGradient hero）+ skill-editor.tsx（带封面 Labeled）+ skill-visual.ts + skill-covers.ts

## 输出

- 01/02/03/04/05 + commands.md
- 代码改动：page.tsx / skill-editor.tsx / skill-visual.ts 三处修改 + skill-covers.ts 整删

## 影响范围

| 层级 | 影响 |
|---|---|
| DB / 后端 | 无 |
| 前端组件 | SkillsPage / SkillCard（grid + list 都去 cover）/ SkillEditor（去封面 Labeled） |
| 数据兼容 | 旧 skill.config.cover 字段保留在数据中，前端不读不写；不影响其他功能 |
| 用户行为 | 卡片更紧凑，更多空间留给名称 + 描述 |

## 约束

- 删除必须彻底，不要留半截（不可保留「fallback 渐变色块」之类的妥协）
- 不破坏现有交互：点击卡片仍打开 SkillDetailModal、内置标记 ✨ 仍可见、category TagPill 仍在、toolbar 仍 sticky、Grid/List 切换 / 3-4-5 列下拉仍工作
- localStorage 兼容

## 验收（AC）

| # | 项 | 期望 |
|---|---|---|
| AC1 | 卡片顶部无 cover hero 渐变块 | ✅ |
| AC2 | list 模式无 40px 渐变方块 / icon / emoji 锚点 | ✅ |
| AC3 | SkillEditor 弹窗内无「封面」Labeled 区段 | ✅ |
| AC4 | skill-covers.ts 文件已删除 | ✅ |
| AC5 | 卡片仍显示：category TagPill + 标题 + 描述 + ✨内置标 + meta + 项目 chip | ✅ |
| AC6 | 卡片点击仍弹 SkillDetailModal | ✅ |
| AC7 | tsc / vitest / docker rebuild / `/skills` 200 全过 | ✅ |
| AC8 | 用户浏览器实测：红框区域消失，封面设置入口消失 | ⏳ |
