# 02 - 现状分析

- Task ID：202605240820-skills-remove-cover
- 日期：2026-05-24

## cover 出现的所有位置（grep 已确认）

| 文件 | 行 | 内容 | 处理 |
|---|---|---|---|
| `web/app/src/app/(dashboard)/skills/page.tsx` | import | `coverGradient` from tag-color | 删 import |
| `web/app/src/app/(dashboard)/skills/page.tsx` | import | `pickSkillAnchor` from _components/skill-visual | 删 import |
| `web/app/src/app/(dashboard)/skills/page.tsx` | SkillCard | `const grad = useMemo(() => coverGradient(skill.slug || skill.id), ...)` | 删 |
| `web/app/src/app/(dashboard)/skills/page.tsx` | SkillCard | `const anchor = useMemo(() => pickSkillAnchor(skill, false), ...)` | 删 |
| `web/app/src/app/(dashboard)/skills/page.tsx` | grid | `<div h-[112px] linear-gradient...>` hero + 锚点 | 整块删 |
| `web/app/src/app/(dashboard)/skills/page.tsx` | list | 40px 渐变方块 + 锚点 | 整块删 |
| `web/app/src/app/(dashboard)/skills/page.tsx` | grid | `systemBadge` 浮在 cover 之上 | 改：浮在 article 右上 |
| `web/app/src/app/(dashboard)/skills/_components/skill-visual.ts` | export | `pickSkillAnchor` / `getCategoryLetter` / `firstEmoji` 间接依赖 | 删（保留 CATEGORY_LABELS + getCategoryIcon 给 categoryPill 用） |
| `web/app/src/components/skills/skill-editor.tsx` | import | `getConfiguredSkillCoverId / getDefaultSkillCover / getSkillCoverById / SKILL_COVERS` | 删 import |
| `web/app/src/components/skills/skill-editor.tsx` | import | `ImageIcon` from lucide | 删（仅 cover 用） |
| `web/app/src/components/skills/skill-editor.tsx` | 423-433 | `coverId / activeCover / setCover` 局部变量 | 删 |
| `web/app/src/components/skills/skill-editor.tsx` | 578-625 | `<Labeled label="封面">` 整块（约 48 行） | 删 |
| `web/app/src/lib/skill-covers.ts` | 整文件 | SKILL_COVERS 8 张 SVG + hash 分配函数 | 整文件删 |
| `web/public/skill-covers/*.svg` | 8 张 SVG | 物理资源 | **不删**（避免 git 噪音；本任务 scope 收紧） |

## 不动的部分

- `tag-color.ts` 的 `coverGradient` / `firstEmoji` / `extractFirstParagraph` —— doc-collections 仍用
- 后端 skill.icon / skill.color / skill.config 字段 —— 数据兼容
- SkillDetailModal 弹窗 + SkillEditor 三视图整体框架
- SkillsPage 顶部 toolbar（sticky / 零数据 chip 半透） —— 上一任务的成果保留
- category TagPill + ✨内置 + meta 行 + project chip —— 上一任务的成果保留

## 删除后卡片大致结构（grid）

```
┌────────────────────────────────┐
│                          ✨     │  ← 角标移到 article 右上（脱离原 cover 容器）
│  [分析]                          │  ← category TagPill
│  代码静态扫描                    │  ← 标题（h3 line-clamp-2）
│  通过 AST 分析与规则匹配……         │  ← 描述（line-clamp-3）
│  ─────────────────────          │
│  策略·5步 · 代码集 · 制品         │  ← meta
│                          📁项目  │
└────────────────────────────────┘
```

更小（约 200px 高），更密集，更纯文字。
